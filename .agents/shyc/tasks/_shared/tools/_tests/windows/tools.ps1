# Windows native process fixture; all installer behavior is tested in JavaScript.
$ErrorActionPreference = 'Stop'
$shycRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../../../..'))
$temporaryRoot = [IO.Path]::GetFullPath((Join-Path ([IO.Path]::GetTempPath()) 'swaw/shycomet/windows-tools')).TrimEnd('\', '/')
$work = [IO.Path]::GetFullPath((Join-Path $temporaryRoot ('shycomet-tools-' + [guid]::NewGuid().ToString())))
[void][IO.Directory]::CreateDirectory($work)
$previous = $env:SHYCOMET_TEST_WORKSPACE
$previousNode = $env:SHYCOMET_SYSTEM_NODE
try {
    Add-Type -TypeDefinition ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'tool-runtime.cs'))) -OutputAssembly (Join-Path $work 'fixture.exe') -OutputType ConsoleApplication
    [IO.File]::WriteAllText((Join-Path $work 'forward-node.mjs'), @'
import {pathToFileURL} from 'node:url';
process.execPath = process.argv[2];
process.argv = process.argv.slice(2);
await import(pathToFileURL(process.argv[1]).href);
'@)
    $env:SHYCOMET_TEST_WORKSPACE = $work
    $env:SHYCOMET_SYSTEM_NODE = (Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    & (Join-Path $shycRoot '.tools/bun/bun.exe') test (Join-Path $PSScriptRoot 'tools.test.mjs') --timeout 15000 @args
    $result = $LASTEXITCODE
} finally {
    $env:SHYCOMET_TEST_WORKSPACE = $previous
    $env:SHYCOMET_SYSTEM_NODE = $previousNode
    if ([IO.Path]::GetDirectoryName($work) -ne $temporaryRoot -or [IO.Path]::GetFileName($work) -notlike 'shycomet-tools-*') {
        throw 'Unexpected test workspace; refusing cleanup'
    }
    Remove-Item -LiteralPath $work -Recurse -Force
}
exit $result
