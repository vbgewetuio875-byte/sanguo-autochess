<#
.SYNOPSIS
    仅绑定本机 127.0.0.1 的零依赖轻量级 HTTP 静态文件预览服务器。
.DESCRIPTION
    基于 PowerShell 内置 .NET System.Net.HttpListener，无需安装 Node.js 或 Python。
    严格仅监听 127.0.0.1（不暴露到公网），支持原生 ES Modules 所需 MIME 类型并防范路径穿越。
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

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".htm"  = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "text/javascript; charset=utf-8"
    ".mjs"  = "text/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".svg"  = "image/svg+xml; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".webp" = "image/webp"
    ".ico"  = "image/x-icon"
    ".txt"  = "text/plain; charset=utf-8"
    ".md"   = "text/markdown; charset=utf-8"
    ".woff2" = "font/woff2"
}

$prefix = "http://127.0.0.1:$Port/"
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
    Write-Output "本地预览服务已启动：$prefix"
    Write-Output "静态根目录：$resolvedRoot"
    Write-Output "安全提示：仅绑定本机 127.0.0.1，按 Ctrl+C 停止服务。"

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
                $response.StatusCode = 405
                $response.Close()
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

            # 拒绝访问隐藏目录/敏感文件（如 .git、.env）
            $segments = $relativePath -split "[/\\]"
            if ($segments | Where-Object { $_.StartsWith(".") }) {
                $response.StatusCode = 403
                $msg = [System.Text.Encoding]::UTF8.GetBytes("403 Forbidden")
                $response.ContentType = "text/plain; charset=utf-8"
                $response.ContentLength64 = $msg.Length
                if ($request.HttpMethod -eq "GET") {
                    $response.OutputStream.Write($msg, 0, $msg.Length)
                }
                $response.Close()
                continue
            }

            $candidatePath = [System.IO.Path]::GetFullPath((Join-Path $resolvedRoot ($relativePath -replace "/", [System.IO.Path]::DirectorySeparatorChar)))
            if (-not $candidatePath.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                $response.StatusCode = 403
                $msg = [System.Text.Encoding]::UTF8.GetBytes("403 Forbidden")
                $response.ContentType = "text/plain; charset=utf-8"
                $response.ContentLength64 = $msg.Length
                if ($request.HttpMethod -eq "GET") {
                    $response.OutputStream.Write($msg, 0, $msg.Length)
                }
                $response.Close()
                continue
            }

            if (Test-Path -LiteralPath $candidatePath -PathType Container) {
                $candidatePath = Join-Path $candidatePath "index.html"
            }

            if (-not (Test-Path -LiteralPath $candidatePath -PathType Leaf)) {
                $response.StatusCode = 404
                $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $response.ContentType = "text/plain; charset=utf-8"
                $response.ContentLength64 = $msg.Length
                if ($request.HttpMethod -eq "GET") {
                    $response.OutputStream.Write($msg, 0, $msg.Length)
                }
                $response.Close()
                continue
            }

            $ext = [System.IO.Path]::GetExtension($candidatePath).ToLowerInvariant()
            $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
            $bytes = [System.IO.File]::ReadAllBytes($candidatePath)

            $response.StatusCode = 200
            $response.ContentType = $contentType
            $response.Headers.Add("Cache-Control", "no-store")
            $response.Headers.Add("X-Content-Type-Options", "nosniff")
            $response.ContentLength64 = $bytes.Length
            if ($request.HttpMethod -eq "GET") {
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            }
            $response.Close()
        } catch {
            try {
                $response.StatusCode = 500
                $response.Close()
            } catch {
                # 忽略已断开连接的响应异常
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
