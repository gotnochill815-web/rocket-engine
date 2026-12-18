$ErrorActionPreference = "Stop"

$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"

[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

$root = Split-Path -Parent $PSScriptRoot

$passed = 0
$failed = 0
$tolerance = 0.00001

function Test-PhysikaCase {
    param(
        [string]$Name,
        [string]$RelativePath,
        [double[]]$ExpectedValues
    )

    $file = Join-Path $root $RelativePath

    Write-Host "`nTesting: $Name"

    if (-not (Test-Path $file)) {
        Write-Host "FAIL: File not found" -ForegroundColor Red
        $script:failed++
        return
    }

    $output = & physika $file 2>&1
    $exitCode = $LASTEXITCODE

    $result = ($output | ForEach-Object {
        $_.ToString()
    }) -join [Environment]::NewLine

    if ($exitCode -ne 0) {
        Write-Host $result
        Write-Host "FAIL: Physika execution error" -ForegroundColor Red
        $script:failed++
        return
    }

    # Extract only lines containing Physika's membership symbol.
    $membership = [string][char]0x2208
    $actualValues = New-Object 'System.Collections.Generic.List[double]'

    foreach ($line in ($result -split "\r?\n")) {
        $index = $line.IndexOf($membership)

        if ($index -lt 0) {
            continue
        }

        $prefix = $line.Substring(0, $index).Trim()

        if ($prefix -match '^([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)') {
            $number = [double]::Parse(
                $matches[1],
                [System.Globalization.CultureInfo]::InvariantCulture
            )

            $actualValues.Add($number)
        }
    }

    if ($actualValues.Count -ne $ExpectedValues.Count) {
        Write-Host "FAIL: Numerical output count mismatch" -ForegroundColor Red
        Write-Host "Expected: $($ExpectedValues.Count)"
        Write-Host "Actual:   $($actualValues.Count)"
        Write-Host $result
        $script:failed++
        return
    }

    $casePassed = $true

    for ($i = 0; $i -lt $ExpectedValues.Count; $i++) {
        $actual = $actualValues[$i]
        $expected = $ExpectedValues[$i]
        $errorValue = [Math]::Abs($actual - $expected)

        Write-Host ("Output {0}: actual={1:R}, expected={2:R}, error={3:E}" -f `
            ($i + 1), $actual, $expected, $errorValue)

        if ($errorValue -gt $script:tolerance) {
            $casePassed = $false
        }
    }

    if ($casePassed) {
        Write-Host "PASS" -ForegroundColor Green
        $script:passed++
    }
    else {
        Write-Host "FAIL: Numerical assertion mismatch" -ForegroundColor Red
        $script:failed++
    }
}

Test-PhysikaCase "Complete architecture" `
    "engine_model\physika\everest_integrated_twin.phyk" `
    @(1.0, 1.0, 0.4012630879878998)

Test-PhysikaCase "Incomplete architecture" `
    "experiments\everest_integrated_negative_test.phyk" `
    @(0.0, 1.0, 0.0)

Test-PhysikaCase "Valid transition reference" `
    "experiments\everest_transition_accuracy_test.phyk" `
    @(0.0, 1.0, 0.5987369392383789, 0.5987359392383789, 0.5987379392383789, 1.0)

Test-PhysikaCase "Invalid transition reference" `
    "experiments\everest_transition_accuracy_negative_test.phyk" `
    @(0.0, 1.0, 0.5987369392383789, 0.599999, 0.600001, 0.0)

Test-PhysikaCase "Healthy component monitoring" `
    "engine_model\physika\everest_monitor_snapshot.phyk" `
    @(1.0, 1.0, 1.0, 1.0, 1.0, 0.4012630879878998)

Test-PhysikaCase "Incomplete component monitoring" `
    "experiments\everest_monitor_negative_test.phyk" `
    @(1.0, 0.0, 1.0, 0.0, 1.0, 0.0)

Write-Host "`n========== REGRESSION SUMMARY =========="
Write-Host "Passed: $passed"
Write-Host "Failed: $failed"
Write-Host "Tolerance: $tolerance"

if ($failed -gt 0) {
    Write-Host "REGRESSION SUITE FAILED" -ForegroundColor Red
    exit 1
}

Write-Host "ALL REGRESSION TESTS PASSED" -ForegroundColor Green