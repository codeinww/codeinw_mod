"""Current-user Windows DPAPI protection for locally stored credentials."""
from __future__ import annotations

import ctypes
import json
import os
from pathlib import Path
from ctypes import wintypes


MAGIC = b"CODEINW-DPAPI-V1\n"


class SecureStoreError(RuntimeError):
    """Raised when protected storage cannot be read or written safely."""


class _DataBlob(ctypes.Structure):
    _fields_ = [
        ("cbData", wintypes.DWORD),
        ("pbData", ctypes.POINTER(ctypes.c_byte)),
    ]


def _dpapi(data: bytes, *, protect: bool) -> bytes:
    if os.name != "nt":
        raise SecureStoreError("El almacenamiento DPAPI solo está disponible en Windows.")
    if not isinstance(data, bytes):
        raise TypeError("DPAPI espera bytes.")

    crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    buffer = ctypes.create_string_buffer(data, max(1, len(data)))
    source = _DataBlob(
        len(data),
        ctypes.cast(buffer, ctypes.POINTER(ctypes.c_byte)),
    )
    destination = _DataBlob()

    if protect:
        function = crypt32.CryptProtectData
        function.argtypes = [
            ctypes.POINTER(_DataBlob), wintypes.LPCWSTR,
            ctypes.POINTER(_DataBlob), ctypes.c_void_p,
            ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DataBlob),
        ]
        function.restype = wintypes.BOOL
        ok = function(
            ctypes.byref(source), "codeinw user credentials",
            None, None, None, 0x1, ctypes.byref(destination),
        )
    else:
        function = crypt32.CryptUnprotectData
        function.argtypes = [
            ctypes.POINTER(_DataBlob), ctypes.c_void_p,
            ctypes.POINTER(_DataBlob), ctypes.c_void_p,
            ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DataBlob),
        ]
        function.restype = wintypes.BOOL
        ok = function(
            ctypes.byref(source), None, None, None, None, 0x1,
            ctypes.byref(destination),
        )

    if not ok:
        raise ctypes.WinError(ctypes.get_last_error())

    try:
        return ctypes.string_at(destination.pbData, destination.cbData)
    finally:
        if destination.pbData:
            kernel32.LocalFree.argtypes = [ctypes.c_void_p]
            kernel32.LocalFree.restype = ctypes.c_void_p
            kernel32.LocalFree(destination.pbData)


def protect_bytes(data: bytes) -> bytes:
    return MAGIC + _dpapi(data, protect=True)


def unprotect_bytes(data: bytes) -> bytes:
    if not data.startswith(MAGIC):
        raise SecureStoreError("El archivo no tiene el formato protegido de codeinw.")
    return _dpapi(data[len(MAGIC):], protect=False)


def _read_json_bytes(raw: bytes):
    return json.loads(raw.decode("utf-8"))


def read_legacy_json(path: Path, default=None):
    path = Path(path)
    try:
        if path.is_file():
            return _read_json_bytes(path.read_bytes())
    except (OSError, UnicodeError, json.JSONDecodeError):
        pass
    return default


def save_protected_json(path: Path, value) -> None:
    path = Path(path)
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    protected = protect_bytes(payload)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    try:
        with temporary.open("wb") as handle:
            handle.write(protected)
            handle.flush()
            os.fsync(handle.fileno())

        # Verify the temporary encrypted copy with the current Windows user
        # before replacing an existing store or deleting any legacy plaintext.
        verified_payload = unprotect_bytes(temporary.read_bytes())
        if verified_payload != payload:
            raise SecureStoreError("La verificación del archivo cifrado no coincide.")
        os.replace(temporary, path)
    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass


def load_protected_json(path: Path, default=None, *, legacy_paths=()):
    """Load DPAPI JSON, migrating plaintext legacy files only after encryption succeeds."""
    path = Path(path)
    if path.is_file():
        raw = path.read_bytes()
        if raw.startswith(MAGIC):
            return _read_json_bytes(unprotect_bytes(raw))
        # A plaintext file at the new path is migrated in place, never returned as a final store.
        value = _read_json_bytes(raw)
        save_protected_json(path, value)
        return value

    for legacy in legacy_paths:
        legacy = Path(legacy)
        value = read_legacy_json(legacy, default=None)
        if value is None:
            continue
        save_protected_json(path, value)
        try:
            legacy.unlink(missing_ok=True)
        except OSError:
            pass
        return value
    return default
