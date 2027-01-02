"""Focused tests for stable paths and Windows DPAPI-backed credential storage."""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from core import paths
from core.secure_store import (
    MAGIC,
    load_protected_json,
    protect_bytes,
    save_protected_json,
)


class StoragePathTests(unittest.TestCase):
    def test_user_data_is_outside_runtime_working_directory(self):
        with tempfile.TemporaryDirectory() as temp:
            roaming = Path(temp) / "Roaming"
            with patch.dict(os.environ, {"APPDATA": str(roaming)}):
                self.assertEqual(paths.app_data_dir(), roaming / "codeinw")
                self.assertEqual(paths.token_store_file(), roaming / "codeinw" / "known_tokens.dpapi")
                self.assertEqual(paths.backups_dir(), roaming / "codeinw" / "backups")
                self.assertEqual(paths.scraped_dir(), roaming / "codeinw" / "scraped")

    def test_legacy_directory_migration_does_not_overwrite_newer_files(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "old" / "backups"
            target = root / "Roaming" / "codeinw" / "backups"
            source.mkdir(parents=True)
            target.mkdir(parents=True)
            (source / "same.json").write_text("old", encoding="utf-8")
            (source / "new.json").write_text("copied", encoding="utf-8")
            (target / "same.json").write_text("newer", encoding="utf-8")

            self.assertEqual(paths.migrate_legacy_directory(target, [source]), 1)
            self.assertEqual((target / "same.json").read_text(encoding="utf-8"), "newer")
            self.assertEqual((target / "new.json").read_text(encoding="utf-8"), "copied")


@unittest.skipUnless(os.name == "nt", "DPAPI solo puede probarse en Windows")
class DpapiStorageTests(unittest.TestCase):
    def test_protected_json_round_trip_and_no_plaintext(self):
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp) / "known_tokens.dpapi"
            sample = [{"token": "sample-token-not-real", "id": "123"}]
            save_protected_json(target, sample)
            raw = target.read_bytes()
            self.assertTrue(raw.startswith(MAGIC))
            self.assertNotIn(b"sample-token-not-real", raw)
            self.assertEqual(load_protected_json(target, []), sample)

    def test_legacy_plaintext_is_encrypted_then_removed(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            legacy = root / "known_tokens.json"
            target = root / "known_tokens.dpapi"
            sample = [{"token": "legacy-sample-token"}]
            legacy.write_text(json.dumps(sample), encoding="utf-8")
            self.assertEqual(load_protected_json(target, [], legacy_paths=[legacy]), sample)
            self.assertFalse(legacy.exists())
            self.assertTrue(target.read_bytes().startswith(MAGIC))
            self.assertEqual(load_protected_json(target, []), sample)


if __name__ == "__main__":
    unittest.main()
