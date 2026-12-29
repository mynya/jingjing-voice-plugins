<#
.SYNOPSIS
  鲸鲸语音 (Jingjing Voice) 三端全自动一键安装脚本 (Antigravity / Codex / DeepSeek Harness)
  自动下载 Breeze-TTS-2.cpp 引擎、轻量版 Q4_K GGUF 模型、以及原仓库 mynya/jingjing-voice 官方音色母带并预编码。
.EXAMPLE
  .\install.ps1
  .\install.ps1 -Platform auto -VoiceDir "D:\Codex\JingVoice" -ModelVariant q4_k
  .\install.ps1 -Platform all -HfMirror "https://hf-mirror.com"
#>
param(
  [ValidateSet("auto", "all", "antigravity", "codex", "dsh")]
  [string]$Platform = "auto",
  [string]$VoiceDir = "",
  [ValidateSet("q4_k", "q4_k-dd2", "q6_k", "q8_0")]
  [string]$ModelVariant = "q4_k",
  [string]$HfMirror = "",
  [switch]$SkipDownload,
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

function Download-FileWithFallback([string[]]$Urls, [string]$DestPath, [string]$Label) {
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
          Move-Item -Force $tmpPath $DestPath
          return $true
        }
      } else {
        Invoke-WebRequest -Uri $u -OutFile $tmpPath -UseBasicParsing
        if ((Test-Path $tmpPath) -and ((Get-Item $tmpPath).Length -gt 1024)) {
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

function Find-BreezeCli([string]$BaseDir) {
  if (-not (Test-Path $BaseDir)) { return "" }
  $found = Get-ChildItem -Path $BaseDir -Recurse -Filter "breeze-cli.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return ""
}

function Find-BreezeServer([string]$BaseDir) {
  if (-not (Test-Path $BaseDir)) { return "" }
  $found = Get-ChildItem -Path $BaseDir -Recurse -Filter "breeze-server.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return ""
}

function Ensure-EngineModelAndVoices {
  Write-Host "`n[1/3] 准备本地引擎、轻量版模型与官方鲸鱼娘音色..." -ForegroundColor Cyan
  Write-Host "  声音模型原仓库：$JING_REF_REPO (原作者：B站 @萌音nya，非商用)" -ForegroundColor DarkCyan
  New-Item -ItemType Directory -Force -Path $VoiceDir, (Join-Path $VoiceDir "bin"), (Join-Path $VoiceDir "voices"), (Join-Path $VoiceDir "audio") | Out-Null

  # 1. Breeze-TTS-2.cpp Vulkan binary
  $cliExe = Find-BreezeCli $VoiceDir
  if (-not $cliExe -and -not $SkipDownload) {
    $zipDest = Join-Path $VoiceDir "bin\$BREEZE_ZIP_NAME"
    $ok = Download-FileWithFallback @($BREEZE_ZIP_URL) $zipDest "Breeze-TTS-2.cpp ($BREEZE_RELEASE_TAG Windows Vulkan)"
    if (-not $ok) {
      throw "下载 Breeze-TTS-2.cpp 失败，请手动下载 $BREEZE_ZIP_URL 并解压到 $VoiceDir\bin\"
    }
    $extractDir = Join-Path $VoiceDir "bin\breeze-tts-2-$BREEZE_RELEASE_TAG-windows-x64-vulkan"
    Expand-Archive -Path $zipDest -DestinationPath $extractDir -Force
    Remove-Item -Force $zipDest -ErrorAction SilentlyContinue
    $cliExe = Find-BreezeCli $VoiceDir
  }
  if ($cliExe) {
    Write-Host "  [OK] 推理引擎：$cliExe" -ForegroundColor Green
  }

  # 2. Breeze-TTS-2 lightweight GGUF model (default: Q4_K ~2.4GB)
  $modelPath = Join-Path $VoiceDir "model.gguf"
  if (-not (Test-Path $modelPath) -and -not $SkipDownload) {
    $urls = @()
    if ($HfMirror) {
      $mirrorBase = $HfMirror.TrimEnd("/")
      $urls += "$mirrorBase/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_REMOTE_FILE"
    }
    $urls += "https://huggingface.co/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_REMOTE_FILE"
    $urls += "https://hf-mirror.com/HoppouAI/Breeze-TTS-2.cpp/resolve/main/$MODEL_REMOTE_FILE"
    $ok = Download-FileWithFallback $urls $modelPath "Breeze-TTS-2 轻量版模型 ($MODEL_REMOTE_FILE)"
    if (-not $ok) {
      throw "下载模型 $MODEL_REMOTE_FILE 失败，请手动下载并保存到 $modelPath"
    }
  }
  if (Test-Path $modelPath) {
    $gb = [Math]::Round((Get-Item $modelPath).Length / 1GB, 2)
    Write-Host "  [OK] 模型文件：$modelPath ($gb GB)" -ForegroundColor Green
  }

  # 3. Official Jingjing reference clips from https://github.com/mynya/jingjing-voice + pre-encode .breeze voices
  foreach ($ref in $JING_REFS) {
    $refPath = Join-Path $VoiceDir $ref.LocalFile
    $voiceFile = Join-Path $VoiceDir "voices\$($ref.VoiceName).breeze"

    if (-not (Test-Path $refPath) -and -not $SkipDownload) {
      $ok = Download-FileWithFallback @($ref.Url) $refPath "官方参考音 $($ref.LocalFile) (mynya/jingjing-voice)"
      if (-not $ok) {
        Write-Host "  [WARN] 下载参考音 $($ref.LocalFile) 失败，可稍后手动从 $JING_REF_REPO 下载" -ForegroundColor Yellow
      }
    }

    if (-not (Test-Path $voiceFile) -and $cliExe -and (Test-Path $modelPath) -and (Test-Path $refPath)) {
      Write-Host "  正在预编码官方音色：$($ref.VoiceName).breeze ..." -ForegroundColor Gray
      Push-Location $VoiceDir
      try {
        & $cliExe "model.gguf" --te-cpu --ref-audio $ref.LocalFile --ref-text $ref.RefText --save-voice $ref.VoiceName 2>&1 | Out-Null
      } finally {
        Pop-Location
      }
    }

    if (Test-Path $voiceFile) {
      Write-Host "  [OK] 已就绪音色：$voiceFile" -ForegroundColor Green
    }
  }
}

function Install-Shared {
  Write-Host "`n[2/3] 安装共享播放设置与桌面快捷方式..." -ForegroundColor Cyan
  Copy-Item (Join-Path $RepoRoot "shared\playback.py") (Join-Path $VoiceDir "playback.py") -Force

  $pyPath = Join-Path $VoiceDir "playback.py"
  $posixVoice = $VoiceDir.Replace("\", "/")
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
  Copy-Item (Join-Path $RepoRoot "platforms\antigravity\*") $dest -Recurse -Force

  Push-Location $dest
  try {
    npm install --no-audit --no-fund
    if (-not (Test-Path "node_modules\esbuild\esbuild.exe") -and (Test-Path "node_modules\esbuild\install.js")) {
      node node_modules\esbuild\install.js
    }
    node ui\build.mjs
  } finally {
    Pop-Location
  }

  $dataDir = Join-Path $dest "data"
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  $cliExe = Find-BreezeCli $VoiceDir
  $srvExe = Find-BreezeServer $VoiceDir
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
  $settings | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $dataDir "settings.json") -Encoding UTF8
  Write-Host "  [OK] Antigravity 插件已安装到：$dest" -ForegroundColor Green
}

function Install-Codex {
  Write-Host "`n[Codex] 安装 jingjing-voice 插件..." -ForegroundColor Cyan
  $dest = Join-Path $env:USERPROFILE ".codex\plugins\cache\local-jing\jingjing-voice\1.0.0"
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Copy-Item (Join-Path $RepoRoot "platforms\codex\*") $dest -Recurse -Force

  $posixVoice = $VoiceDir.Replace("\", "/")
  foreach ($f in @("skills\voice\say.py", "skills\voice\playback.py")) {
    $fp = Join-Path $dest $f
    if (Test-Path $fp) {
      $content = Get-Content $fp -Raw -Encoding UTF8
      $content = $content.Replace("D:/Codex/JingVoice", $posixVoice)
      Set-Content $fp -Value $content -Encoding UTF8
    }
  }
  Write-Host "  [OK] Codex 插件已安装到：$dest" -ForegroundColor Green
}

function Install-DSH {
  Write-Host "`n[DeepSeek Harness] 安装 dsh-jingjing-voice 插件..." -ForegroundColor Cyan
  $dshPlugins = Join-Path $env:USERPROFILE ".dsh\plugins\dsh-jingjing-voice"
  New-Item -ItemType Directory -Force -Path $dshPlugins | Out-Null
  Copy-Item (Join-Path $RepoRoot "platforms\deepseek-harness\*") $dshPlugins -Recurse -Force

  $idx = Join-Path $dshPlugins "index.js"
  if (Test-Path $idx) {
    $content = Get-Content $idx -Raw -Encoding UTF8
    $escaped = $VoiceDir.Replace("\", "\\")
    $content = $content.Replace('D:\\Codex\\JingVoice', $escaped)
    Set-Content $idx -Value $content -Encoding UTF8
  }

  $profileDir = Join-Path $env:USERPROFILE ".dsh\profiles\desktop"
  $pkgPath = Join-Path $profileDir "package.json"
  if (Test-Path $pkgPath) {
    $pkg = Get-Content $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $pkg.dependencies) { $pkg | Add-Member -NotePropertyName dependencies -NotePropertyValue ([pscustomobject]@{}) }
    $pkg.dependencies | Add-Member -NotePropertyName "dsh-jingjing-voice" -NotePropertyValue "file:../../plugins/dsh-jingjing-voice" -Force
    if ($pkg.dsh -and $pkg.dsh.profile -and $pkg.dsh.profile.bundles) {
      $bundles = [System.Collections.ArrayList]@($pkg.dsh.profile.bundles)
      if (-not $bundles.Contains("dsh-jingjing-voice")) {
        [void]$bundles.Add("dsh-jingjing-voice")
        $pkg.dsh.profile.bundles = @($bundles)
      }
    }
    $pkg | ConvertTo-Json -Depth 10 | Set-Content $pkgPath -Encoding UTF8
    Write-Host "  [OK] 已注册到 $pkgPath（请在 $profileDir 运行 pnpm install 并重启 DeepSeek Harness）" -ForegroundColor Green
  } else {
    Write-Host "  [WARN] 已复制到 $dshPlugins（未找到 desktop profile，请手动注册）" -ForegroundColor Yellow
  }
}

$targets = @()
if ($Platform -eq "all") {
  $targets = @("antigravity", "codex", "dsh")
} elseif ($Platform -eq "auto") {
  if (Test-Path (Join-Path $env:USERPROFILE ".gemini")) { $targets += "antigravity" }
  if (Test-Path (Join-Path $env:USERPROFILE ".codex"))  { $targets += "codex" }
  if (Test-Path (Join-Path $env:USERPROFILE ".dsh"))    { $targets += "dsh" }
  if ($targets.Count -eq 0) { $targets = @("antigravity") }
} else {
  $targets = @($Platform)
}

Write-Host "=== 鲸鲸语音 (Jingjing Voice) 三端一键安装 ===" -ForegroundColor Cyan
Write-Host "目标平台：$($targets -join ', ') | 安装目录：$VoiceDir | 模型规格：$ModelVariant" -ForegroundColor White

Ensure-EngineModelAndVoices
Install-Shared

Write-Host "`n[3/3] 安装平台插件..." -ForegroundColor Cyan
foreach ($t in $targets) {
  switch ($t) {
    "antigravity" { Install-Antigravity }
    "codex"       { Install-Codex }
    "dsh"         { Install-DSH }
  }
}

Write-Host "`n全部安装完成！可直接点播放体验鲸鱼娘语音（双击桌面「鲸鲸语音设置」可随时切换点击/自动播放）。" -ForegroundColor Green
