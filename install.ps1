<#
.SYNOPSIS
  鲸鲸语音 (Jingjing Voice) 三端全自动一键安装脚本 (Antigravity / Codex / DeepSeek Harness)
  自动下载 Breeze-TTS-2.cpp 引擎、Q8_0 GGUF 模型、以及原仓库 mynya/jingjing-voice 官方音色母带并预编码。
.EXAMPLE
  .\install.ps1
  .\install.ps1 -Platform auto -VoiceDir "D:\Codex\JingVoice" -ModelVariant q8_0
  .\install.ps1 -Platform all -HfMirror "https://hf-mirror.com"
#>
param(
  [ValidateSet("auto", "all", "antigravity", "codex", "dsh")]
  [string]$Platform = "auto",
  [string]$VoiceDir = "",
  [ValidateSet("q4_k", "q4_k-dd2", "q6_k", "q8_0")]
  [string]$ModelVariant = "q8_0",
  [string]$HfMirror = "",
  [ValidateRange(1024,65535)]
  [int]$DshPort = 8774,
  [switch]$SkipDownload,
  [switch]$SkipTest,
  [switch]$SkipShortcut
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not $VoiceDir) {
  if (Test-Path "D:\Codex\JingVoice") {
    $VoiceDir = "D:\Codex\JingVoice"
  } else {
    $VoiceDir = Join-Path $env:USERPROFILE "JingVoice"
  }
}

$BREEZE_RELEASE_TAG = "v0.1.7"
$BREEZE_ZIP_NAME    = "breeze-tts-2-v0.1.7-windows-x64-vulkan.zip"
$BREEZE_ZIP_URL     = "https://github.com/HoppouAI/Breeze-TTS-2.cpp/releases/download/$BREEZE_RELEASE_TAG/$BREEZE_ZIP_NAME"

$MODEL_FILE_MAP = @{
  "q4_k"     = "breeze-tts-2-q4_k.gguf"
  "q4_k-dd2" = "breeze-tts-2-q4_k-dd2.gguf"
  "q6_k"     = "breeze-tts-2-q6_k.gguf"
  "q8_0"     = "breeze-tts-2-q8_0.gguf"
}
$MODEL_REMOTE_FILE = $MODEL_FILE_MAP[$ModelVariant]

$VoiceDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($VoiceDir)
$Hashes = @{
  "breeze-tts-2-q4_k-dd2.gguf" = "6d675f8c1ce43bdd368489e9c9f52a725e9ede23e3bbf338ec5c9c31d8169cf0"
  "breeze-tts-2-q4_k.gguf" = "483418fbbb438f5f1c08dbe2b017e42db0f1d126765cd3f772d8622a30a4915c"
  "breeze-tts-2-q6_k.gguf" = "0eb51de6cbccd54b1c408198797254ac46b3cbd55ca1174c630eaac6d01064d3"
  "breeze-tts-2-q8_0.gguf" = "a02bcc4b69b0601032727f8040c4942149b1b73aa0f69022fe5aaa6a8f0ef879"
  "breeze-tts-2-v0.1.7-windows-x64-vulkan.zip" = "63fb117e5c6b04e33ac513d6ca80c621d01bdbdebcf7a8486f872d181ae3c88f"
  "daily.wav" = "5236b18fc36e52a571582592c012090a211020b72a06a0befd70ae3f9e71dc9e"
  "ref_jing_xie_10s.wav" = "8e6eafe1cfd60c9d4e881a9f86257567ade86b258ed65a5601aac3e23b8f9ec1"
}

function Write-Utf8($Path, $Text) {
  [IO.File]::WriteAllText($Path, $Text, [Text.UTF8Encoding]::new($false))
}

function Confirm-File($Path, $Expected) {
  if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $Expected) {
    throw "SHA256 校验失败：$Path"
  }
}

# Official Jingjing voice reference clips from https://github.com/mynya/jingjing-voice (Author: Bilibili @萌音nya)
$JING_REF_REPO = "https://github.com/mynya/jingjing-voice"
$JING_REFS = @(
  @{
    VoiceName = "jing"
    LocalFile = "daily.wav"
    Url       = "https://raw.githubusercontent.com/mynya/jingjing-voice/main/refs/ref_jing_10s.wav"
    RefText   = "好想你能天天陪着我。现在真来了，你又不乐意了？我又不是故意偷看的。怎么能想这么危险的事呢？"
  },
  @{
    VoiceName = "jing-xie"
    LocalFile = "ref_jing_xie_10s.wav"
    Url       = "https://raw.githubusercontent.com/mynya/jingjing-voice/main/refs/ref_jing_xie_10s.wav"
    RefText   = "现在真来了，你又不乐意了？现在的观众就爱看这个！我又不是故意偷看的。好想你能天天陪着我。"
  }
)

function Download-FileWithFallback([string[]]$Urls, [string]$DestPath, [string]$Label, [string]$Expected) {
  $parent = Split-Path -Parent $DestPath
  New-Item -ItemType Directory -Force -Path $parent | Out-Null
  $tmpPath = "$DestPath.part"

  foreach ($u in $Urls) {
    if (-not $u) { continue }
    Write-Host "  正在下载 $Label ..." -ForegroundColor Gray
    Write-Host "  来源：$u" -ForegroundColor DarkGray
    try {
      if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        & curl.exe -fL --retry 3 --retry-delay 2 -C - -o $tmpPath $u
        if ($LASTEXITCODE -eq 0 -and (Test-Path $tmpPath) -and ((Get-Item $tmpPath).Length -gt 1024)) {
          try { Confirm-File $tmpPath $Expected } catch {
            Write-Warning $_
            Remove-Item -LiteralPath $tmpPath -Force
            continue
          }
          Move-Item -Force $tmpPath $DestPath
          return $true
        }
      } else {
        Invoke-WebRequest -Uri $u -OutFile $tmpPath -UseBasicParsing
        if ((Test-Path $tmpPath) -and ((Get-Item $tmpPath).Length -gt 1024)) {
          try { Confirm-File $tmpPath $Expected } catch {
            Write-Warning $_
            Remove-Item -LiteralPath $tmpPath -Force
            continue
          }
          Move-Item -Force $tmpPath $DestPath
          return $true
        }
      }
    } catch {
      Write-Host "  下载失败，尝试下一个镜像源..." -ForegroundColor Yellow
    }
  }
  return $false
}

function Ensure-EngineModelAndVoices {
  Write-Host "`n[1/3] 准备本地引擎、共享模型与官方鲸鱼娘音色..." -ForegroundColor Cyan
  Write-Host "  声音模型原仓库：$JING_REF_REPO (原作者：B站 @萌音nya，非商用)" -ForegroundColor DarkCyan
  New-Item -ItemType Directory -Force -Path $VoiceDir, (Join-Path $VoiceDir "bin"), (Join-Path $VoiceDir "voices"), (Join-Path $VoiceDir "audio") | Out-Null

  # 1. Breeze-TTS-2.cpp Vulkan binary
  $engineFolder = "breeze-tts-2-$BREEZE_RELEASE_TAG-windows-x64-vulkan"
  $engineRoot = Join-Path $VoiceDir "bin\$engineFolder"
  $expected = Join-Path $engineRoot "breeze-cli.exe"
  $nested = Join-Path $engineRoot "$engineFolder\breeze-cli.exe"
  if (!(Test-Path $expected) -and (Test-Path $nested)) {
    Get-ChildItem -LiteralPath (Split-Path -Parent $nested) -File | Copy-Item -Destination $engineRoot -Force
  }
  if (!(Test-Path $expected) -and -not $SkipDownload) {
    $zipDest = Join-Path $VoiceDir "bin\$BREEZE_ZIP_NAME"
    $ok = Download-FileWithFallback @($BREEZE_ZIP_URL) $zipDest "Breeze-TTS-2.cpp ($BREEZE_RELEASE_TAG Windows Vulkan)" $Hashes[$BREEZE_ZIP_NAME]
    if (-not $ok) {
      throw "下载 Breeze-TTS-2.cpp 失败，请手动下载 $BREEZE_ZIP_URL 并解压到 $VoiceDir\bin\"
    }
    $extractDir = Join-Path $VoiceDir "bin"
    Expand-Archive -Path $zipDest -DestinationPath $extractDir -Force
    Remove-Item -Force $zipDest -ErrorAction SilentlyContinue
  }
  if (!(Test-Path $expected)) { throw "未找到 breeze-cli.exe，请检查 bin 目录或取消 -SkipDownload" }
  $cliExe = $expected
  if ($cliExe) {
    Write-Host "  [OK] 推理引擎：$cliExe" -ForegroundColor Green
  }

  # 2. Breeze-TTS-2 shared GGUF model (default: Q8_0, 3.32 GiB)
  $modelPath = Join-Path $VoiceDir "model.gguf"
  $current = $null
  if (Test-Path $modelPath) {
    $digest = (Get-FileHash -LiteralPath $modelPath -Algorithm SHA256).Hash
    $current = $MODEL_FILE_MAP.Values | Where-Object { $Hashes[$_] -eq $digest }
    if (-not $current) { throw "已有模型不匹配已知 SHA256，保留原文件。请另选 -VoiceDir 或移走 $modelPath" }
  }
  if ($current -ne $MODEL_REMOTE_FILE) {
    $candidate = Join-Path $VoiceDir $MODEL_REMOTE_FILE
    if (Test-Path $candidate) {
      Confirm-File $candidate $Hashes[$MODEL_REMOTE_FILE]
    } else {
      if ($SkipDownload) { throw "离线目录缺少 $MODEL_REMOTE_FILE" }
      $urls = @()
      if ($HfMirror) {
        $mirrorBase = $HfMirror.TrimEnd("/")
        $urls += "$mirrorBase/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_REMOTE_FILE"
      }
      $urls += "https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_REMOTE_FILE"
      $urls += "https://hf-mirror.com/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_REMOTE_FILE"
      $ok = Download-FileWithFallback $urls $candidate "Breeze-TTS-2 共享模型 ($MODEL_REMOTE_FILE)" $Hashes[$MODEL_REMOTE_FILE]
      if (-not $ok) {
        throw "下载模型 $MODEL_REMOTE_FILE 失败，请手动下载并保存到 $candidate"
      }
    }
    if ($current) {
      $backup = Join-Path $VoiceDir $current
      if (Test-Path $backup) { Confirm-File $backup $Hashes[$current] }
      [IO.File]::Replace($candidate, $modelPath, $backup)
    } else {
      Move-Item -LiteralPath $candidate -Destination $modelPath
    }
  }
  Write-Utf8 (Join-Path $VoiceDir "model-variant.txt") $MODEL_REMOTE_FILE
  Write-Host "  当前模型：$MODEL_REMOTE_FILE"
  if (Test-Path $modelPath) {
    $gb = [Math]::Round((Get-Item $modelPath).Length / 1GB, 2)
    Write-Host "  [OK] 模型文件：$modelPath ($gb GiB)" -ForegroundColor Green
  }

  # 3. Official Jingjing reference clips from https://github.com/mynya/jingjing-voice + pre-encode .breeze voices
  foreach ($ref in $JING_REFS) {
    $refPath = Join-Path $VoiceDir $ref.LocalFile
    $voiceFile = Join-Path $VoiceDir "voices\$($ref.VoiceName).breeze"

    if (-not (Test-Path $refPath) -and -not $SkipDownload) {
      $ok = Download-FileWithFallback @($ref.Url) $refPath "官方参考音 $($ref.LocalFile) (mynya/jingjing-voice)" $Hashes[$ref.LocalFile]
      if (-not $ok) {
        throw "参考音下载失败：$($ref.LocalFile)"
      }
    }

    if (Test-Path $refPath) { Confirm-File $refPath $Hashes[$ref.LocalFile] }
    if (-not (Test-Path $voiceFile) -and $cliExe -and (Test-Path $modelPath) -and (Test-Path $refPath)) {
      Write-Host "  正在预编码官方音色：$($ref.VoiceName).breeze ..." -ForegroundColor Gray
      Push-Location $VoiceDir
      try {
        & $cliExe "model.gguf" --te-cpu --ref-audio $ref.LocalFile --ref-text $ref.RefText --save-voice $ref.VoiceName
        if ($LASTEXITCODE -ne 0) { throw "预编码失败：$($ref.VoiceName)" }
      } finally {
        Pop-Location
      }
    }

    if (!(Test-Path $voiceFile) -or !(Get-Item $voiceFile).Length) { throw "缺少有效音色：$voiceFile" }
    if (Test-Path $voiceFile) {
      Write-Host "  [OK] 已就绪音色：$voiceFile" -ForegroundColor Green
    }
  }
}

function Install-Shared {
  Write-Host "`n[2/3] 安装共享播放设置与桌面快捷方式..." -ForegroundColor Cyan
  Copy-Item (Join-Path $RepoRoot "shared\playback.py") (Join-Path $VoiceDir "playback.py") -Force

  $pyPath = Join-Path $VoiceDir "playback.py"
  $posixVoice = $VoiceDir.Replace("\", "/").Replace("'","\'")
  $content = Get-Content $pyPath -Raw -Encoding UTF8
  $content = $content.Replace("D:/Codex/JingVoice", $posixVoice)
  Set-Content $pyPath -Value $content -Encoding UTF8

  if (-not $SkipShortcut) {
    $pyw = (Get-Command pythonw.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1)
    if (-not $pyw) {
      $py = (Get-Command python.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1)
      if ($py) { $pyw = Join-Path (Split-Path -Parent $py) "pythonw.exe" }
    }
    if ($pyw -and (Test-Path $pyw)) {
      $desktop = [Environment]::GetFolderPath("Desktop")
      if (!$desktop -or !(Test-Path $desktop)) { Write-Warning "当前账户没有桌面，请直接运行 playback.py"; return }
      $lnkPath = Join-Path $desktop "鲸鲸语音设置.lnk"
      $sh = New-Object -ComObject WScript.Shell
      $lnk = $sh.CreateShortcut($lnkPath)
      $lnk.TargetPath = $pyw
      $lnk.Arguments = "-I `"$VoiceDir\playback.py`""
      $lnk.WorkingDirectory = $VoiceDir
      $lnk.Description = "鲸鲸语音 · 播放模式设置（三端同步）"
      $lnk.Save()
      Write-Host "  [OK] 桌面快捷方式：$lnkPath" -ForegroundColor Green
    }
  }
}

function Install-Antigravity {
  Write-Host "`n[Antigravity] 安装 jingjing-voice 插件..." -ForegroundColor Cyan
  $dest = Join-Path $env:USERPROFILE ".gemini\config\plugins\jingjing-voice"
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Get-ChildItem (Join-Path $RepoRoot "platforms\antigravity") | Where-Object { $_.Name -notin @("node_modules","data","dist") } |
    Copy-Item -Destination $dest -Recurse -Force

  Push-Location $dest
  try {
    npm.cmd ci --no-audit --no-fund
    if ($LASTEXITCODE) { throw "npm install 失败" }
    node ui\build.mjs
    if ($LASTEXITCODE) { throw "构建界面失败" }
  } finally {
    Pop-Location
  }

  $dataDir = Join-Path $dest "data"
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  $engineRoot = Join-Path $VoiceDir "bin\breeze-tts-2-$BREEZE_RELEASE_TAG-windows-x64-vulkan"
  $cliExe = Join-Path $engineRoot 'breeze-cli.exe'
  $srvExe = Join-Path $engineRoot 'breeze-server.exe'
  $settings = [ordered]@{
    playMode        = "click"
    engine          = "cli"
    style           = "auto"
    voiceId         = "jing"
    modelPath       = (Join-Path $VoiceDir "model.gguf")
    breezeCliExe    = $cliExe
    breezeServerExe = $srvExe
    voicesDir       = (Join-Path $VoiceDir "voices")
    serverUrl       = "http://127.0.0.1:8772"
    autoStartServer = $false
    seed            = 42
    maxChars        = 240
  }
  $cfg = Join-Path $dataDir "settings.json"
  if (Test-Path $cfg) {
    $old = Get-Content $cfg -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($key in 'playMode','style','voiceId','seed','maxChars') {
      if ($null -ne $old.$key) { $settings[$key] = $old.$key }
    }
  }
  Write-Utf8 $cfg ($settings | ConvertTo-Json -Depth 8)
  Write-Host "  [OK] Antigravity 插件已安装到：$dest" -ForegroundColor Green
}

function Install-Codex {
  Write-Host "`n[Codex] 安装 jingjing-voice 插件..." -ForegroundColor Cyan
  $market = Join-Path $VoiceDir "codex-market"
  $dest = Join-Path $market "plugins\jingjing-voice"
  $meta = Join-Path $market ".agents\plugins"
  New-Item -ItemType Directory -Force -Path $meta | Out-Null
  Copy-Item (Join-Path $RepoRoot "platforms\marketplace.json") $meta -Force
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Copy-Item (Join-Path $RepoRoot "platforms\codex\*") $dest -Recurse -Force

  $posixVoice = $VoiceDir.Replace("\", "/").Replace("'","\'")
  foreach ($f in @("skills\voice\say.py", "skills\voice\playback.py")) {
    $fp = Join-Path $dest $f
    if (Test-Path $fp) {
      $content = Get-Content $fp -Raw -Encoding UTF8
      $content = $content.Replace("D:/Codex/JingVoice", $posixVoice)
      Set-Content $fp -Value $content -Encoding UTF8
    }
  }
  $listing = codex plugin marketplace list --json
  if ($LASTEXITCODE) { throw "无法列出 Codex 插件市场，请更新 Codex CLI" }
  $old = ($listing | ConvertFrom-Json).marketplaces | Where-Object name -eq 'local-jing'
  $migrate = $old -and ($old.root -ne $market)
  if ($migrate) {
    $prior = Get-Content -LiteralPath (Join-Path $old.root ".agents\plugins\marketplace.json") -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($prior.plugins.Count -ne 1 -or $prior.plugins[0].name -ne 'jingjing-voice') {
      throw "local-jing 已被其他市场占用，未更改原配置"
    }
    codex plugin marketplace remove local-jing
    if ($LASTEXITCODE) { throw "无法迁移旧市场" }
  }
  try {
    codex plugin marketplace add "$market"
    if ($LASTEXITCODE) { throw "注册 Codex 插件市场失败" }
    codex plugin add jingjing-voice@local-jing
    if ($LASTEXITCODE) { throw "启用 Codex 插件失败" }
  } catch {
    if ($migrate) {
      codex plugin marketplace remove local-jing
      codex plugin marketplace add "$($old.root)"
      codex plugin add jingjing-voice@local-jing
    }
    throw
  }
  Write-Host "  [OK] 请在 Codex 设置 > Hooks 审阅鲸鲸语音的 SessionStart 和 UserPromptSubmit，信任后新开对话。" -ForegroundColor Green
}

function Install-DSH {
  Write-Host "`n[DeepSeek Harness] 安装 dsh-jingjing-voice 插件..." -ForegroundColor Cyan
  $dshPlugins = Join-Path $env:USERPROFILE ".dsh\plugins\dsh-jingjing-voice"
  New-Item -ItemType Directory -Force -Path $dshPlugins | Out-Null
  Get-ChildItem (Join-Path $RepoRoot "platforms\deepseek-harness") | Where-Object { $_.Name -notin @("node_modules",".cache") } |
    Copy-Item -Destination $dshPlugins -Recurse -Force

  $idx = Join-Path $dshPlugins "index.js"
  if (Test-Path $idx) {
    $content = Get-Content $idx -Raw -Encoding UTF8
    $escaped = $VoiceDir.Replace("\", "\\")
    $content = $content.Replace('D:\\Codex\\JingVoice', $escaped)
    $content = $content.Replace("PROXY_PORT || 8774", "PROXY_PORT || $DshPort")
    Write-Utf8 $idx $content
    $client = Join-Path $dshPlugins "client.js"
    Write-Utf8 $client ((Get-Content $client -Raw -Encoding UTF8).Replace("127.0.0.1:8774", "127.0.0.1:$DshPort"))
  }

  $profileDir = Join-Path $env:USERPROFILE ".dsh\profiles\desktop"
  $pkgPath = Join-Path $profileDir "package.json"
  if (Test-Path $pkgPath) {
    $pkg = Get-Content $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $pkg.dependencies) { $pkg | Add-Member -NotePropertyName dependencies -NotePropertyValue ([pscustomobject]@{}) }
    $pkg.dependencies | Add-Member -NotePropertyName "dsh-jingjing-voice" -NotePropertyValue "file:../../plugins/dsh-jingjing-voice" -Force
    if ($pkg.dsh -and $pkg.dsh.profile -and $null -eq $pkg.dsh.profile.bundles) {
      $pkg.dsh.profile | Add-Member -NotePropertyName bundles -NotePropertyValue @() -Force
    }
    if ($pkg.dsh -and $pkg.dsh.profile -and $null -ne $pkg.dsh.profile.bundles) {
      $bundles = [System.Collections.ArrayList]@($pkg.dsh.profile.bundles)
      if (-not $bundles.Contains("dsh-jingjing-voice")) {
        [void]$bundles.Add("dsh-jingjing-voice")
        $pkg.dsh.profile.bundles = @($bundles)
      }
    }
    if ($null -eq $pkg.dsh.profile.bundles) { throw "未识别 DSH profile，未改写 $pkgPath" }
    $backupPath = "$pkgPath.jing-$([guid]::NewGuid().ToString('N')).bak"
    Copy-Item -LiteralPath $pkgPath -Destination $backupPath
    Write-Utf8 $pkgPath ($pkg | ConvertTo-Json -Depth 100)
    Push-Location $profileDir
    try {
      $bundled = Get-Process 'DeepSeek Harness' -ErrorAction SilentlyContinue |
        Where-Object Path | Select-Object -First 1 -ExpandProperty Path
      if ($bundled) {
        $bundled = Join-Path (Split-Path $bundled) 'resources\runtime\primary-runtime\dependencies\pnpm\bin\pnpm.cjs'
      }
      if (Get-Command pnpm.cmd -ErrorAction SilentlyContinue) {
        pnpm.cmd install --no-frozen-lockfile
      } elseif ($bundled -and (Test-Path $bundled)) {
        node $bundled install --no-frozen-lockfile
      } else {
        npx.cmd --yes pnpm@10.28.0 install --no-frozen-lockfile
      }
      if ($LASTEXITCODE) { throw "DSH 依赖安装失败" }
      node -e "import('dsh-jingjing-voice').then(m=>{if(typeof m.apply!=='function')process.exit(1)})"
      if ($LASTEXITCODE) { throw "DSH 插件未能加载" }
    } catch {
      Copy-Item -LiteralPath $backupPath -Destination $pkgPath -Force
      throw
    } finally { Pop-Location }
    Write-Host "  [OK] 已注册并验证 DSH 插件，请完整退出并重新打开 DeepSeek Harness。" -ForegroundColor Green
  } else {
    throw "未找到 DSH desktop profile，请先启动一次 DeepSeek Harness"
  }
}

$targets = @()
if ($Platform -eq "all") {
  $targets = @("antigravity", "codex", "dsh")
} elseif ($Platform -eq "auto") {
  if (Test-Path (Join-Path $env:USERPROFILE ".gemini")) { $targets += "antigravity" }
  if (Test-Path (Join-Path $env:USERPROFILE ".codex"))  { $targets += "codex" }
  if (Test-Path (Join-Path $env:USERPROFILE ".dsh\profiles\desktop\package.json"))    { $targets += "dsh" }
  if ($targets.Count -eq 0) { throw "未发现支持的客户端，请启动客户端后重试或指定 -Platform" }
} else {
  $targets = @($Platform)
}

Write-Host "=== 鲸鲸语音 (Jingjing Voice) 三端一键安装 ===" -ForegroundColor Cyan
Write-Host "目标平台：$($targets -join ', ') | 安装目录：$VoiceDir | 模型规格：$ModelVariant" -ForegroundColor White

if ($targets -contains "codex") {
  if (!(Get-Command codex -ErrorAction SilentlyContinue)) { throw "请先安装支持 plugin 命令的 Codex CLI" }
}
if ($targets -contains "dsh" -or $targets -contains "antigravity") {
  node -e "if(Number(process.versions.node.split('.')[0])<22)process.exit(1)"
  if ($LASTEXITCODE -or !(Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw "需要 Node.js 22 或更高版本和 npm" }
}
python -I -c "import sys, tkinter, winsound;sys.exit(sys.version_info < (3,9))"
if ($LASTEXITCODE) { throw "需要 Windows Python 3.9+，包含 Tk、winsound 和 pythonw" }

Ensure-EngineModelAndVoices
Install-Shared

if (!$SkipTest) {
  Push-Location $VoiceDir
  try {
    $cli = Join-Path $VoiceDir "bin\breeze-tts-2-$BREEZE_RELEASE_TAG-windows-x64-vulkan\breeze-cli.exe"
    $sample = Join-Path $VoiceDir ("audio\check-" + [guid]::NewGuid().ToString("N") + ".wav")
    & $cli "model.gguf" --te-cpu --voice jing --seed 42 --text "你好。今天过得怎么样？" --output $sample
    if ($LASTEXITCODE) { throw "本地语音自检失败" }
    python -I -c "import wave,sys; w=wave.open(sys.argv[1]); sys.exit(0 if w.getparams()[:3]==(1,2,24000) and w.getnframes()>2400 and any(w.readframes(w.getnframes())) else 1)" $sample
    if ($LASTEXITCODE) { throw "自检音频无效" }
    Write-Host "  [OK] 本地合成测试通过：$sample"
  } finally { Pop-Location }
}

Write-Host "`n[3/3] 安装平台插件..." -ForegroundColor Cyan
foreach ($t in $targets) {
  switch ($t) {
    "antigravity" { Install-Antigravity }
    "codex"       { Install-Codex }
    "dsh"         { Install-DSH }
  }
}

Write-Host "`n安装步骤已结束，请按各平台提示完成启用（双击桌面「鲸鲸语音设置」可随时切换点击/自动播放）。" -ForegroundColor Green
