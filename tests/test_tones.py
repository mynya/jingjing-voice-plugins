import json
from pathlib import Path
import runpy
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "之前失败了，现在终于搞定了！": "happy",
    "之前失败了，现在重试": "natural",
    "我没成功": "natural",
    "我不开心": "natural",
    "别难过，我陪你": "soft",
    "他写了“好委屈”": "natural",
    "真开心！我很难过。": "natural",
    "我很难过": "sad",
    "脸红了": "shy",
    "抱抱": "cling",
    "哈哈": "tease",
    "自动语气误判很严重": "natural",
    "晚安": "soft",
    "脚本安装成功了": "natural",
    "哈哈，先打开页面，点击设置，选择目录，保存，关闭窗口。": "natural",
    "之前我很难过，不过现在真开心！": "happy",
    "示例代码 `抱抱`": "natural",
}


class ToneTests(unittest.TestCase):
    def test_three_clients(self):
        classify = runpy.run_path(str(ROOT / "platforms/codex/skills/voice/say.py"))["detect_style"]
        js = """
        import {detectStyleFromText as f} from './platforms/antigravity/src/config.mjs';
        import {detectStyleFromText as g} from './platforms/deepseek-harness/tone.mjs';
        import fs from 'node:fs';
        let texts=JSON.parse(fs.readFileSync(0,'utf8'));
        console.log(JSON.stringify(texts.map(t=>[f(t),g(t)])));
        """
        results = json.loads(subprocess.check_output(
            ["node", "--input-type=module", "-e", js], cwd=ROOT,
            input=json.dumps(list(CASES)).encode()))
        for i, (text, expected) in enumerate(CASES.items()):
            with self.subTest(text=text):
                self.assertEqual([classify(text), *results[i]], [expected] * 3)


if __name__ == "__main__":
    unittest.main()
