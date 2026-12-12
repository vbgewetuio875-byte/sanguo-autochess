<#
.SYNOPSIS
    仅绑定本机 127.0.0.1 的零依赖轻量级 HTTP 静态文件预览服务器。
.DESCRIPTION
    基于 PowerShell 内置 .NET System.Net.HttpListener，无需安装 Node.js 或 Python。
    严格仅监听 127.0.0.1（不暴露到公网），仅开放静态白名单文件类型，
    拒绝 scripts/、隐藏目录、重解析点（符号链接/目录联接）及目录越界访问。
.EXAMPLE
    pwsh -File .\scripts\serve-local.ps1 -Port 8080
#>
[CmdletBinding()]
param(
    [ValidateRange(1024, 65535)]
    [int]$Port = 8080,

    [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$resolvedRoot = [System.IO.Path]::GetFullPath($Root).TrimEnd([System.IO.Path]::DirectorySeparatorChar)
$rootPrefix = $resolvedRoot + [System.IO.Path]::DirectorySeparatorChar

# 仅允许前端静态白名单扩展名（禁止下载 .ps1、.md、未知文件等内部资源）
$mimeTypes = @{
    ".html"  = "text/html; charset=utf-8"
    ".htm"   = "text/html; charset=utf-8"
    ".css"   = "text/css; charset=utf-8"
    ".js"    = "text/javascript; charset=utf-8"
    ".mjs"   = "text/javascript; charset=utf-8"
    ".json"  = "application/json; charset=utf-8"
    ".svg"   = "image/svg+xml; charset=utf-8"
    ".png"   = "image/png"
    ".jpg"   = "image/jpeg"
    ".jpeg"  = "image/jpeg"
    ".webp"  = "image/webp"
    ".ico"   = "image/x-icon"
    ".woff2" = "font/woff2"
}

$blockedTopDirs = @("scripts", ".git")

function Send-PlainStatus {
    param(
        [System.Net.HttpListenerResponse]$Response,
        [int]$StatusCode,
        [string]$Body,
        [string]$Method,
        [hashtable]$ExtraHeaders = @{}
    )
    $Response.StatusCode = $StatusCode
    $Response.ContentType = "text/plain; charset=utf-8"
    $Response.Headers.Add("Cache-Control", "no-store")
    $Response.Headers.Add("X-Content-Type-Options", "nosniff")
    foreach ($k in $ExtraHeaders.Keys) {
        $Response.Headers.Add($k, $ExtraHeaders[$k])
    }
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($Body)
    $Response.ContentLength64 = $bytes.Length
    if ($Method -eq "GET") {
        $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $Response.Close()
}

function Test-HasReparsePointInSubpath {
    param(
        [string]$BaseDir,
        [string]$TargetPath
    )
    $relative = [System.IO.Path]::GetRelativePath($BaseDir, $TargetPath)
    $current = $BaseDir
    foreach ($part in ($relative -split "[/\\]")) {
        if ([string]::IsNullOrWhiteSpace($part) -or $part -eq ".") { continue }
        $current = Join-Path $current $part
        if (Test-Path -LiteralPath $current) {
            $attrs = [System.IO.File]::GetAttributes($current)
            if (($attrs -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
                return $true
            }
        }
    }
    return $false
}

$prefix = "http://127.0.0.1:$Port/"
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
    Write-Output "本地预览服务已启动：$prefix"
    Write-Output "静态根目录：$resolvedRoot"
    Write-Output "安全提示：仅绑定本机 127.0.0.1，仅开放静态白名单资源，按 Ctrl+C 停止服务。"

    while ($listener.IsListening) {
        $contextTask = $listener.GetContextAsync()
        while (-not $contextTask.AsyncWaitHandle.WaitOne(200)) {
            if (-not $listener.IsListening) { break }
        }
        if (-not $listener.IsListening) { break }

        $context = $contextTask.GetAwaiter().GetResult()
        $request = $context.Request
        $response = $context.Response

        try {
            if ($request.HttpMethod -notin @("GET", "HEAD")) {
                Send-PlainStatus -Response $response -StatusCode 405 -Body "405 Method Not Allowed" -Method $request.HttpMethod -ExtraHeaders @{ "Allow" = "GET, HEAD" }
                continue
            }

            $rawPath = [System.Uri]::UnescapeDataString($request.Url.AbsolutePath)
            if ([string]::IsNullOrWhiteSpace($rawPath) -or $rawPath -eq "/") {
                $relativePath = "index.html"
            } else {
                $relativePath = $rawPath.TrimStart("/")
                if ($relativePath.EndsWith("/")) {
                    $relativePath = $relativePath + "index.html"
                }
            }

            $segments = @($relativePath -split "[/\\]" | Where-Object { $_ -ne "" })
            # 拒绝隐藏目录/敏感文件（以点开头）及非静态目录（如 scripts/）
            if (($segments | Where-Object { $_.StartsWith(".") }) -or
                ($segments.Count -gt 0 -and ($blockedTopDirs -contains $segments[0].ToLowerInvariant()))) {
                Send-PlainStatus -Response $response -StatusCode 403 -Body "403 Forbidden" -Method $request.HttpMethod
                continue
            }

            $candidatePath = [System.IO.Path]::GetFullPath((Join-Path $resolvedRoot ($relativePath -replace "/", [System.IO.Path]::DirectorySeparatorChar)))
            if (-not $candidatePath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                Send-PlainStatus -Response $response -StatusCode 403 -Body "403 Forbidden" -Method $request.HttpMethod
                continue
            }

            if (Test-Path -LiteralPath $candidatePath -PathType Container) {
                $candidatePath = Join-Path $candidatePath "index.html"
            }

            if (-not (Test-Path -LiteralPath $candidatePath -PathType Leaf)) {
                Send-PlainStatus -Response $response -StatusCode 404 -Body "404 Not Found" -Method $request.HttpMethod
                continue
            }

            # 拒绝符号链接 / NTFS 目录联接，防止通过文件系统链接越界读取根目录外文件
            if (Test-HasReparsePointInSubpath -BaseDir $resolvedRoot -TargetPath $candidatePath) {
                Send-PlainStatus -Response $response -StatusCode 403 -Body "403 Forbidden" -Method $request.HttpMethod
                continue
            }

            $ext = [System.IO.Path]::GetExtension($candidatePath).ToLowerInvariant()
            if (-not $mimeTypes.ContainsKey($ext)) {
                Send-PlainStatus -Response $response -StatusCode 403 -Body "403 Forbidden" -Method $request.HttpMethod
                continue
            }

            $fileInfo = [System.IO.FileInfo]::new($candidatePath)
            $response.StatusCode = 200
            $response.ContentType = $mimeTypes[$ext]
            $response.Headers.Add("Cache-Control", "no-store")
            $response.Headers.Add("X-Content-Type-Options", "nosniff")
            $response.ContentLength64 = $fileInfo.Length

            if ($request.HttpMethod -eq "GET") {
                $fileStream = [System.IO.File]::OpenRead($candidatePath)
                try {
                    $fileStream.CopyTo($response.OutputStream)
                } finally {
                    $fileStream.Dispose()
                }
            }
            $response.Close()
        } catch {
            Write-Warning ("本地预览请求处理异常：{0}" -f $_.Exception.Message)
            try {
                $response.StatusCode = 500
                $response.Close()
            } catch {
                # 客户端连接已提前关闭
            }
        }
    }
} finally {
    if ($listener.IsListening) {
        $listener.Stop()
    }
    $listener.Close()
    Write-Output "本地预览服务已停止。"
}
