<#
.SYNOPSIS
  鲸鲸语音 (Jingjing Voice) 三端统一安装脚本 (Antigravity / Codex / DeepSeek Harness)
.EXAMPLE
  .\install.ps1 -Platform auto -VoiceDir "D:\Codex\JingVoice"
  .\install.ps1 -Platform antigravity -VoiceDir "D:\Codex\JingVoice"
  .\install.ps1 -Platform all
#>
param(
  [ValidateSet("auto", "all", "antigravity", "codex", "dsh")]
  [string]$Platform = "auto",
  [string]$VoiceDir = "D:\Codex\JingVoice",
  [switch]$SkipShortcut
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

function Find-BreezeCli([string]$BaseDir) {
  if (-not (Test-Path $BaseDir)) { return "" }
  $found = Get-ChildItem -Path $BaseDir -Recurse -Filter "breeze-cli.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return (Join-Path $BaseDir "bin\breeze-tts-2-v0.1.7-windows-x64-vulkan\breeze-cli.exe")
}

function Find-BreezeServer([string]$BaseDir) {
  if (-not (Test-Path $BaseDir)) { return "" }
  $found = Get-ChildItem -Path $BaseDir -Recurse -Filter "breeze-server.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($found) { return $found.FullName }
  return (Join-Path $BaseDir "bin\breeze-tts-2-v0.1.7-windows-x64-vulkan\breeze-server.exe")
}

function Install-Shared {
  Write-Host "`n[Shared] 安装共享播放设置与桌面快捷方式..." -ForegroundColor Cyan
  New-Item -ItemType Directory -Force -Path $VoiceDir, (Join-Path $VoiceDir "audio"), (Join-Path $VoiceDir "voices") | Out-Null
  Copy-Item (Join-Path $RepoRoot "shared\playback.py") (Join-Path $VoiceDir "playback.py") -Force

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
      Write-Host "  已创建桌面快捷方式：$lnkPath" -ForegroundColor Green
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
  Write-Host "  Antigravity 插件已安装到：$dest" -ForegroundColor Green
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
  Write-Host "  Codex 插件已安装到：$dest" -ForegroundColor Green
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
    Write-Host "  已注册到 $pkgPath（请在 $profileDir 运行 pnpm install 并重启 DeepSeek Harness）" -ForegroundColor Green
  } else {
    Write-Host "  已复制到 $dshPlugins（未找到 desktop profile，请手动添加到 package.json）" -ForegroundColor Yellow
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

Write-Host "目标平台：$($targets -join ', ') | 模型目录：$VoiceDir" -ForegroundColor White
Install-Shared
foreach ($t in $targets) {
  switch ($t) {
    "antigravity" { Install-Antigravity }
    "codex"       { Install-Codex }
    "dsh"         { Install-DSH }
  }
}

Write-Host "`n安装完成！" -ForegroundColor Green
if (-not (Test-Path (Join-Path $VoiceDir "model.gguf"))) {
  Write-Host "提示：未检测到 $VoiceDir\model.gguf，请按 README.md 下载 Breeze-TTS-2 GGUF 模型与 breeze-cli.exe。" -ForegroundColor Yellow
}
