import tempfile
import unittest
from pathlib import Path

from installer_support import preserve_legacy_install_data, validate_install_target


class InstallerDataPreservationTests(unittest.TestCase):
    def test_preserves_legacy_data_outside_install_folder(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            install = root / "install"
            roaming = root / "roaming" / "codeinw"
            local = root / "local" / "codeinw"
            (install / "backups").mkdir(parents=True)
            (install / "data" / "avatar_cache").mkdir(parents=True)
            (install / "known_tokens.json").write_text('[{"token":"legacy"}]', encoding="utf-8")
            (install / "spotify_oauth.json").write_text('{"refresh_token":"legacy"}', encoding="utf-8")
            (install / "backups" / "dm.json").write_text("backup", encoding="utf-8")
            (install / "data" / "avatar_cache" / "avatar.png").write_bytes(b"avatar")

            copied = preserve_legacy_install_data(install, roaming, local)

            self.assertEqual(len(copied), 4)
            self.assertEqual((roaming / "known_tokens.json").read_text(encoding="utf-8"), '[{"token":"legacy"}]')
            self.assertEqual((root / "roaming" / "DiscordVoiceManager" / "spotify_oauth.json").read_text(encoding="utf-8"), '{"refresh_token":"legacy"}')
            self.assertEqual((roaming / "backups" / "dm.json").read_text(encoding="utf-8"), "backup")
            self.assertEqual((local / "avatar_cache" / "avatar.png").read_bytes(), b"avatar")
            self.assertTrue((install / "known_tokens.json").exists())

    def test_rejects_install_paths_that_overlap_user_data(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "profile" / "codeinw"
            data.mkdir(parents=True)
            for unsafe in (data, data / "install", data.parent):
                with self.subTest(path=unsafe):
                    with self.assertRaises(ValueError):
                        validate_install_target(unsafe, [data])

    def test_accepts_normal_program_install_path(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            data = root / "profile" / "codeinw"
            install = root / "programs" / "codeinw"
            self.assertEqual(validate_install_target(install, [data]), install.resolve())

    def test_aborts_when_legacy_data_cannot_be_copied(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            install = root / "install"
            install.mkdir()
            (install / "known_tokens.json").write_text("legacy", encoding="utf-8")
            roaming_blocker = root / "roaming"
            roaming_blocker.write_text("not a directory", encoding="utf-8")

            with self.assertRaises(OSError):
                preserve_legacy_install_data(
                    install, roaming_blocker / "codeinw", root / "local" / "codeinw"
                )

            self.assertEqual(
                (install / "known_tokens.json").read_text(encoding="utf-8"),
                "legacy",
            )

    def test_never_overwrites_newer_user_data(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            install = root / "install"
            roaming = root / "roaming"
            local = root / "local"
            install.mkdir()
            roaming.mkdir()
            local.mkdir()
            (install / "known_tokens.json").write_text("old", encoding="utf-8")
            (roaming / "known_tokens.json").write_text("new", encoding="utf-8")

            preserve_legacy_install_data(install, roaming, local)

            self.assertEqual((roaming / "known_tokens.json").read_text(encoding="utf-8"), "new")


if __name__ == "__main__":
    unittest.main()
