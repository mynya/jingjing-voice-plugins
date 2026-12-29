"""Windows smoke tests without a model, network access or audible playback."""
import runpy
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SKILL = ROOT / "platforms/codex/skills/voice"


class VoiceTests(unittest.TestCase):
    def test_styles(self):
        detect = runpy.run_path(str(SKILL / "say.py"))["detect_style"]
        for phrase, expected in zip(
            ["今天", "太好了", "晚安", "哈哈", "脸红", "抱抱", "委屈"],
            ["natural", "happy", "soft", "tease", "shy", "cling", "sad"],
        ):
            self.assertEqual(detect(phrase), expected)

    def test_click_and_stop(self):
        shared = ROOT / "shared/playback.py"
        self.assertEqual(shared.read_bytes(), (SKILL / "playback.py").read_bytes())
        play = runpy.run_path(str(shared))["play"]
        with TemporaryDirectory() as tmp, patch.dict(play.__globals__, BASE=Path(tmp)):
            (Path(tmp) / "playback.id").write_text("one")
            with patch("wave.open") as wav, patch("winsound.PlaySound") as sound:
                wav.return_value.__enter__.return_value.getnframes.return_value = 0
                wav.return_value.__enter__.return_value.getframerate.return_value = 24000
                play("silent.wav", "one")
                sound.assert_not_called()
                play("silent.wav", "one", manual=True)
                self.assertEqual(sound.call_count, 2)
                sound.reset_mock()
                (Path(tmp) / "playback.txt").write_text("auto")
                play("silent.wav", "old")
                sound.assert_not_called()
                play("silent.wav", "one")
                self.assertEqual(sound.call_count, 2)


if __name__ == "__main__":
    unittest.main()
