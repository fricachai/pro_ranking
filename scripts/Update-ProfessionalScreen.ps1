[CmdletBinding()]
param(
    [switch]$Publish,
    [int]$PagesTimeoutSeconds = 900
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$ReportDir = Join-Path $RepoRoot 'professional-screen-report'
$Generator = Join-Path $RepoRoot 'full-professional-stock-screen.js'
$EventFetcher = Join-Path $RepoRoot 'fetch-events.js'
$SnapshotCapture = Join-Path $RepoRoot 'scripts/Capture-HorizonBacktestSnapshot.js'
$LatestJson = Join-Path $ReportDir 'latest.json'
$LatestHtml = Join-Path $ReportDir 'latest.html'
$IndexHtml = Join-Path $RepoRoot 'index.html'
$LogDir = Join-Path $ReportDir 'logs'
$LiveUrl = 'https://fricachai.github.io/pro_ranking/'
$PagesWorkflow = 'deploy-pages.yml'
$LatestEventsJson = Join-Path $ReportDir 'events/latest-events.json'
$latestEventsExistedBeforeRun = $false
$latestEventsBytesBeforeRun = $null
$eventRefreshStarted = $false
$reportGenerationCompleted = $false
$previousReportFingerprint = $null
$currentReportFingerprint = $null
$dataChanged = $true
$checkedAt = (Get-Date).ToString('o')
$publishedTag = $null

function Assert-Command {
    param([Parameter(Mandatory)][string]$Name)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Required command not found: $Name"
    }
}

function Invoke-Git {
    param([Parameter(Mandatory)][string[]]$Arguments)
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & git @Arguments 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
    if ($exitCode -ne 0) {
        throw "git $($Arguments -join ' ') failed:`n$($output -join "`n")"
    }
    return $output
}

function Invoke-NodeLogged {
    param(
        [Parameter(Mandatory)][string[]]$Arguments,
        [Parameter(Mandatory)][string]$LogPath
    )
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        # Node stderr is retained in the run log; exit code controls the gate.
        # Stream each line so the single-shell controller can expose progress
        # while long event and report-generation stages are still running.
        $output = @(& node @Arguments 2>&1 | ForEach-Object {
            $line = [string]$_
            $line | Add-Content -LiteralPath $LogPath -Encoding utf8
            $line
        })
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
    return $exitCode
}

function Get-ChangedPaths {
    $lines = @(Invoke-Git -Arguments @('status', '--porcelain=v1'))
    return @($lines | ForEach-Object {
        if ($_.Length -ge 4) { $_.Substring(3).Trim('"').Replace('\', '/') }
    } | Where-Object { $_ })
}

function Get-FinancialPeriodOrdinal {
    param([AllowNull()][string]$Period)
    if ([string]::IsNullOrWhiteSpace($Period) -or $Period -notmatch '^(\d{4})Q([1-4])$') { return $null }
    return ([int]$Matches[1] * 4) + [int]$Matches[2]
}

function Get-ReportFingerprint {
    param([Parameter(Mandatory)][string]$Path)

    if (-not (Test-Path -LiteralPath $Path)) { return $null }
    $value = Get-Content -LiteralPath $Path -Raw -Encoding utf8 | ConvertFrom-Json
    if ($value.meta) {
        $value.meta.PSObject.Properties.Remove('generatedAt')
        $value.meta.PSObject.Properties.Remove('eventCheckedAt')
    }
    if ($value.eventsMeta) {
        $value.eventsMeta.PSObject.Properties.Remove('fetchedAt')
    }
    if ($value.PSObject.Properties['internationalContext']) {
        $value.internationalContext.PSObject.Properties.Remove('checkedAt')
        foreach ($source in $value.internationalContext.sources) { $source.PSObject.Properties.Remove('checkedAt') }
    }
    if ($value.PSObject.Properties['macroOverlay']) { $value.macroOverlay.PSObject.Properties.Remove('checkedAt') }
    $normalized = $value | ConvertTo-Json -Depth 100 -Compress
    $bytes = [Text.Encoding]::UTF8.GetBytes($normalized)
    $sha256 = [Security.Cryptography.SHA256]::Create()
    try {
        return ([BitConverter]::ToString($sha256.ComputeHash($bytes))).Replace('-', '')
    }
    finally {
        $sha256.Dispose()
    }
}

function Get-Sha256Hex {
    param([Parameter(Mandatory)][byte[]]$Bytes)
    $sha256 = [Security.Cryptography.SHA256]::Create()
    try {
        return ([BitConverter]::ToString($sha256.ComputeHash($Bytes))).Replace('-', '')
    }
    finally {
        $sha256.Dispose()
    }
}

function Get-NormalizedHtmlHash {
    param([Parameter(Mandatory)][byte[]]$Bytes)
    $utf8 = New-Object System.Text.UTF8Encoding($false, $true)
    $decoded = $utf8.GetString($Bytes)
    $normalized = ($decoded -replace "`r`n", "`n") -replace "`r", "`n"
    $outputBytes = [Text.Encoding]::UTF8.GetBytes($normalized)
    return Get-Sha256Hex -Bytes $outputBytes
}

function Get-PagesWorkflowRuns {
    param([AllowNull()][string]$Commit)

    $arguments = @('run', 'list', '--workflow', $PagesWorkflow, '--limit', '20', '--json', 'databaseId,status,conclusion,createdAt,updatedAt,headSha,name,workflowName,url')
    $raw = & gh @arguments 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Unable to query Pages workflow runs:`n$($raw -join "`n")"
    }
    $joined = ($raw -join "`n").Trim()
    if (-not $joined) { return @() }
    $runs = @(ConvertFrom-Json $joined)
    if (-not [string]::IsNullOrWhiteSpace($Commit)) {
        $runs = @($runs | Where-Object { $_.headSha -eq $Commit })
    }
    return $runs
}

function Get-LiveReportState {
    param([Parameter(Mandatory)][string]$ExpectedEtfDate)

    $decisionTimingToken = -join @([char]0x5224, [char]0x65B7, [char]0x6642, [char]0x9EDE, [char]0xFF5C)
    $cacheBust = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $response = Invoke-WebRequest -Uri "${LiveUrl}?v=$cacheBust" -UseBasicParsing
    if ($response.RawContentStream.CanSeek) { $response.RawContentStream.Position = 0 }
    $memory = New-Object System.IO.MemoryStream
    try {
        $response.RawContentStream.CopyTo($memory)
        $liveBytes = $memory.ToArray()
    }
    finally {
        $memory.Dispose()
    }
    $localBytes = [IO.File]::ReadAllBytes($IndexHtml)
    $localHash = Get-NormalizedHtmlHash -Bytes $localBytes
    $liveHash = Get-NormalizedHtmlHash -Bytes $liveBytes
    $required = @('INTERNATIONAL_CONTEXT_V1', 'internationalContext', 'quickGuide', 'checkPublishedUpdate', 'LIVE_QUOTE_REFRESH_V1', 'refreshLiveQuotes', 'liveQuoteStatus', 'data-live-quote-price', 'POSITION_LIVE_OBSERVATION_V1', 'data-live-observation', 'POSITION_ZONE_CHART_V1', 'data-position-zone-chart', $decisionTimingToken, 'NEWS_PRICING_RADAR_V1', 'NEWS_BREAKOUT_RADAR_V1', 'newsPricingRadar', 'data-news-breakout-radar', 'top30TableWrap', 'fullTableWrap', 'es-kd', 'stochasticPoints', 'positionDecisionSummary', 'quotePhaseBanner', 'horizon-score-strip', 'score-tabs', 'scoreTabPanel', 'cross-horizon-reading', 'long-coverage-note', 'table-sort-button', 'data-table-sort', 'todayAction', 'nextCheck', $ExpectedEtfDate)
    $missing = @($required | Where-Object { -not $response.Content.Contains($_) })
    return [pscustomobject]@{
        StatusCode = [int]$response.StatusCode
        ByteMatch = ($localHash -eq $liveHash)
        LocalHash = $localHash
        LiveHash = $liveHash
        Missing = $missing
    }
}

function Wait-GitHubPagesQueueIdle {
    $deadline = (Get-Date).AddSeconds($PagesTimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $runs = @(Get-PagesWorkflowRuns)
        $activeRuns = @($runs | Where-Object { $_.status -in @('queued', 'in_progress', 'waiting', 'requested') })
        if ($activeRuns.Count -eq 0) {
            Write-Host 'GitHub Pages deployment queue is idle.'
            return
        }
        $ids = @($activeRuns | ForEach-Object { [string]$_.databaseId }) -join ','
        Write-Host "Waiting for active Pages workflow run(s) before push: $ids"
        Start-Sleep -Seconds 10
    }
    throw "GitHub Pages deployment queue did not become idle within $PagesTimeoutSeconds seconds."
}

function Test-LiveReport {
    param(
        [Parameter(Mandatory)][string]$ExpectedCommit,
        [Parameter(Mandatory)][string]$ExpectedEtfDate
    )

    # Pages deployment rule: DO NOT cancel active runs or use the legacy Pages build API.
    # The explicit workflow and exact live byte match are authoritative.
    # Retry the failed workflow at most once and never create another data commit.
    $deadline = (Get-Date).AddSeconds($PagesTimeoutSeconds)
    $retryOnce = $false
    $dispatchGraceDeadline = (Get-Date).AddSeconds(45)
    $lastLiveState = $null
    while ((Get-Date) -lt $deadline) {
        $runs = @(Get-PagesWorkflowRuns -Commit $ExpectedCommit)
        $activeRuns = @($runs | Where-Object { $_.status -in @('queued', 'in_progress', 'waiting', 'requested') })
        if ($activeRuns.Count -gt 0) {
            Write-Host "Waiting for $($activeRuns.Count) active Pages workflow run(s) for commit $ExpectedCommit..."
            Start-Sleep -Seconds 10
            continue
        }

        $lastLiveState = Get-LiveReportState -ExpectedEtfDate $ExpectedEtfDate
        if ($lastLiveState.StatusCode -eq 200 -and $lastLiveState.ByteMatch -and $lastLiveState.Missing.Count -eq 0) {
            $successfulRuns = @($runs | Where-Object { $_.status -eq 'completed' -and $_.conclusion -eq 'success' })
            if ($successfulRuns.Count -gt 0) {
                Write-Host "PAGES_AUDIT_STATUS=complete commit=$ExpectedCommit"
            }
            else {
                Write-Host "PAGES_AUDIT_STATUS=content_live_actions_incomplete commit=$ExpectedCommit"
            }
            return
        }

        $failedRuns = @($runs | Where-Object { $_.status -eq 'completed' -and $_.conclusion -in @('failure', 'cancelled', 'timed_out', 'stale', 'startup_failure', 'action_required') })
        if ($failedRuns.Count -gt 0 -and -not $retryOnce) {
            $failedRun = $failedRuns | Sort-Object createdAt -Descending | Select-Object -First 1
            Write-Host "Pages workflow failed for commit $ExpectedCommit. Requesting one controlled failed-job rerun: $($failedRun.databaseId)"
            $retryRaw = & gh run rerun $failedRun.databaseId --failed 2>&1
            if ($LASTEXITCODE -ne 0) {
                throw "Unable to rerun the failed Pages workflow:`n$($retryRaw -join "`n")"
            }
            $retryOnce = $true
            Start-Sleep -Seconds 10
            continue
        }
        if ($failedRuns.Count -gt 0 -and $retryOnce) {
            throw "GitHub Pages workflow failed again after one controlled rerun. commit=$ExpectedCommit live=$($lastLiveState.LiveHash) local=$($lastLiveState.LocalHash)"
        }

        if ($runs.Count -eq 0 -and (Get-Date) -ge $dispatchGraceDeadline -and -not $retryOnce) {
            Write-Host "No Pages workflow run was discovered for commit $ExpectedCommit. Requesting one controlled workflow dispatch."
            $dispatchRaw = & gh workflow run $PagesWorkflow --ref main 2>&1
            if ($LASTEXITCODE -ne 0) {
                throw "Unable to dispatch the Pages workflow:`n$($dispatchRaw -join "`n")"
            }
            $retryOnce = $true
            Start-Sleep -Seconds 10
            continue
        }

        Write-Host "Waiting for Pages workflow/CDN propagation. commit=$ExpectedCommit liveMatch=$($lastLiveState.ByteMatch)"
        Start-Sleep -Seconds 8
    }

    $liveSummary = if ($lastLiveState) { "live=$($lastLiveState.LiveHash) local=$($lastLiveState.LocalHash) missing=$($lastLiveState.Missing -join ',')" } else { 'live=not_checked' }
    throw "GitHub Pages did not publish commit $ExpectedCommit within $PagesTimeoutSeconds seconds. $liveSummary"
}

Assert-Command -Name 'node'
Assert-Command -Name 'git'
if ($Publish) { Assert-Command -Name 'gh' }

Push-Location $RepoRoot
try {
    if (-not (Test-Path $Generator)) { throw "Generator not found: $Generator" }
    $initialChanges = @(Get-ChangedPaths)
    if ($initialChanges.Count -gt 0) {
        throw 'The working tree is not clean. Update stopped to protect existing changes.'
    }
    $latestEventsExistedBeforeRun = Test-Path -LiteralPath $LatestEventsJson
    if ($latestEventsExistedBeforeRun) {
        $latestEventsBytesBeforeRun = [IO.File]::ReadAllBytes($LatestEventsJson)
    }
    $previousReportFingerprint = Get-ReportFingerprint -Path $LatestJson

    if ($Publish) {
        $branch = (Invoke-Git -Arguments @('branch', '--show-current') | Select-Object -First 1).Trim()
        if ($branch -ne 'main') { throw "Publishing is only allowed from main. Current branch: $branch" }
        $remoteUrl = (Invoke-Git -Arguments @('remote', 'get-url', 'origin') | Select-Object -First 1).Trim()
        if ($remoteUrl -notmatch 'github\.com[/:]fricachai/pro_ranking(?:\.git)?$') {
            throw "Unexpected origin remote: $remoteUrl"
        }
        $authOutput = & gh auth status 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "GitHub CLI is not authenticated:`n$($authOutput -join "`n")"
        }
        Invoke-Git -Arguments @('fetch', 'origin', 'main') | Out-Null
        $headBeforeRefresh = (Invoke-Git -Arguments @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
        $originBeforeRefresh = (Invoke-Git -Arguments @('rev-parse', 'origin/main') | Select-Object -First 1).Trim()
        if ($headBeforeRefresh -ne $originBeforeRefresh) {
            throw "Local main is not synchronized with origin/main. HEAD=$headBeforeRefresh origin/main=$originBeforeRefresh"
        }
    }

    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
    $timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    $logPath = Join-Path $LogDir "daily-refresh-$timestamp.log"

    foreach ($scriptPath in @($Generator, $EventFetcher, $SnapshotCapture)) {
        $syntaxExitCode = Invoke-NodeLogged -Arguments @('--check', $scriptPath) -LogPath $logPath
        if ($syntaxExitCode -ne 0) {
            throw "JavaScript syntax check failed: $scriptPath. Log: $logPath"
        }
    }

    # MI_QFIIS must be fetched sequentially. Weekend/holiday dates are skipped,
    # and temporarily failed dates are retried without relaxing the 11-day gate.
    $generatorContent = Get-Content $Generator -Raw -Encoding utf8
    foreach ($requiredForeignHistoryToken in @(
        'mapLimit(retryDates, 1',
        'calendarDatesEnding(asOfIso, FOREIGN_HOLDING_LOOKBACK_CALENDAR_DAYS)',
        'FOREIGN_HOLDING_MAX_PASSES = 3',
        'FOREIGN_HOLDING_REQUIRED_DAYS = 11',
        'latestUsableSourceDate('
    )) {
        if (-not $generatorContent.Contains($requiredForeignHistoryToken)) {
            throw "Foreign-holding history safeguard is missing: $requiredForeignHistoryToken"
        }
    }

    if (-not (Test-Path $EventFetcher)) { throw "Event fetcher not found: $EventFetcher" }
    $refreshStartedUtc = [DateTime]::UtcNow
    Write-Host 'Fetching and validating events and news data...'
    $eventRefreshStarted = $true
    $eventExitCode = Invoke-NodeLogged -Arguments @($EventFetcher) -LogPath $logPath
    if ($eventExitCode -ne 0) {
        $tail = Get-Content $logPath -Tail 60 -Encoding utf8
        throw "Event and news refresh failed. Publishing stale events is not allowed. Log: $logPath`n$($tail -join "`n")"
    }

    if (-not (Test-Path $LatestEventsJson)) { throw "Events output is missing: $LatestEventsJson" }
    $eventData = Get-Content $LatestEventsJson -Raw -Encoding utf8 | ConvertFrom-Json
    if (-not $eventData.fetchedAt -or -not $eventData.sourceScope -or -not $eventData.sourceStatus) {
        throw 'Events output is missing fetchedAt, sourceScope, or sourceStatus.'
    }
    $eventFetchedAt = [DateTimeOffset]::Parse([string]$eventData.fetchedAt)
    if ($eventFetchedAt.UtcDateTime -lt $refreshStartedUtc.AddMinutes(-2)) {
        throw "Events output was not refreshed in this run: $($eventData.fetchedAt)"
    }
    if ($eventData.sourceScope.yahooNews -ne $true -or $eventData.sourceScope.officialMaterialInfo -ne $true) {
        throw 'Yahoo news and official material information must both be enabled.'
    }
    if ([int]$eventData.sourceStatus.etfStockCodes -lt 300) {
        throw "ETF stock-code coverage is too low: $($eventData.sourceStatus.etfStockCodes)"
    }
    if ([int]$eventData.sourceStatus.xiaoyuItems -lt 1 -or [int]$eventData.sourceStatus.officialMaterialItems -lt 1) {
        throw 'Xiaoyu events or official material information returned no valid items.'
    }
    $newsStatus = $eventData.sourceStatus.yahooNews
    if ([int]$newsStatus.requestedStocks -lt 300) {
        throw "Yahoo news request scope is insufficient: requested=$($newsStatus.requestedStocks)"
    }
    if ([string]$newsStatus.status -notin @('complete', 'partial', 'unavailable')) {
        throw "Yahoo news source status is invalid: $($newsStatus.status)"
    }
    $eventTypeNames = @($eventData.events | Group-Object eventType | ForEach-Object Name)
    foreach ($requiredEventType in @('material_info')) {
        if ($eventTypeNames -notcontains $requiredEventType) {
            throw "Required event type is missing: $requiredEventType"
        }
    }
    if ([int]$newsStatus.itemCount -gt 0 -and $eventTypeNames -notcontains 'news_pending') {
        throw 'Yahoo news items were fetched but news_pending events are missing.'
    }

    Write-Host "Event refresh complete. Yahoo status=$($newsStatus.status). Generating professional screen..."
    $generatorExitCode = Invoke-NodeLogged -Arguments @($Generator) -LogPath $logPath
    if ($generatorExitCode -ne 0) {
        $tail = Get-Content $logPath -Tail 60 -Encoding utf8
        throw "Report generation failed. Log: $logPath`n$($tail -join "`n")"
    }
    $reportGenerationCompleted = $true
    Write-Host 'Report generation complete. Validating publishable output...'

    foreach ($path in @($LatestJson, $LatestHtml)) {
        if (-not (Test-Path $path)) { throw "Required output is missing: $path" }
    }
    $latestHtmlContent = Get-Content $LatestHtml -Raw -Encoding utf8
    foreach ($requiredAuthToken in @('id="loginGate"', 'pro-ranking-auth-v1', 'id="logoutButton"', 'const AUTH_ACCOUNTS=', "username:'frica'", "username:'Amanda'", 'triggerLabel=', 'operationPriceHtml', 'es-kd', 'stochasticPoints', 'positionDecisionSummary', 'positionDecisionMeta', 'tracking-toggle', 'id="quotePhaseBanner"', 'LIVE_QUOTE_REFRESH_V1', 'id="refreshLiveQuotes"', 'data-live-quote-price', 'data-live-pnl', 'data-live-trigger-gap', 'stock-k-chat-proxy.fricachai.workers.dev', 'horizon-score-strip', 'score-tabs', 'scoreTabPanel', 'cross-horizon-reading', 'long-coverage-note', 'table-sort-button', 'data-table-sort', 'horizonScores', 'dataHealth', 'decisionMode', 'positionReasons', 'isLimitUp', 'todayAction', 'nextCheck', 'NEWS_PRICING_RADAR_V1', 'NEWS_BREAKOUT_RADAR_V1', 'newsPricingRadar', 'data-news-breakout-radar', 'zoneText')) {
        if (-not $latestHtmlContent.Contains($requiredAuthToken)) {
            throw "Required login gate token is missing: $requiredAuthToken"
        }
    }
    $decisionTimingToken = -join @([char]0x5224, [char]0x65B7, [char]0x6642, [char]0x9EDE, [char]0xFF5C)
    foreach ($requiredLiveObservationToken in @('POSITION_LIVE_OBSERVATION_V1', 'data-live-observation', $decisionTimingToken)) {
        if (-not $latestHtmlContent.Contains($requiredLiveObservationToken)) {
            throw "Required live-position observation token is missing: $requiredLiveObservationToken"
        }
    }
    foreach ($requiredLiveObservationToken in @('POSITION_LIVE_OBSERVATION_V1', 'data-live-observation', $decisionTimingToken)) {
        if (-not $latestHtmlContent.Contains($requiredLiveObservationToken)) {
            throw "Required live-position observation token is missing: $requiredLiveObservationToken"
        }
    }
    $defenseReminderToken = -join @([char]0x9632, [char]0x5B88, [char]0x50F9, [char]0x63D0, [char]0x9192)
    $actionTransitionToken = -join @([char]0x5DF2, [char]0x6301, [char]0x6709, [char]0x52D5, [char]0x4F5C, [char]0xFF0F, [char]0x8F49, [char]0x63DB)
    foreach ($removedPositionToken in @('actionTransitionHtml', $defenseReminderToken, $actionTransitionToken)) {
        if ($latestHtmlContent.Contains($removedPositionToken)) {
            throw "Removed position token is still present: $removedPositionToken"
        }
    }
    if (-not $latestHtmlContent.Contains('/^[0-9]{4}$/')) {
        throw 'Position import validation is missing the four-digit stock-code check.'
    }
    if ($latestHtmlContent.Contains('/^d{4}$/')) {
        throw 'Position import validation lost its digit character class during HTML generation.'
    }

    $report = Get-Content $LatestJson -Raw -Encoding utf8 | ConvertFrom-Json
    $contextExitCode = Invoke-NodeLogged -Arguments @((Join-Path $RepoRoot 'scripts/Test-InternationalContext.js'), '--report', $LatestJson) -LogPath $logPath
    if ($contextExitCode -ne 0) { throw 'International context validation failed.' }
    $contextCheckedAt = [DateTimeOffset]::Parse([string]$report.internationalContext.checkedAt)
    if ($contextCheckedAt.UtcDateTime -lt $refreshStartedUtc.AddMinutes(-2)) { throw 'International context was not checked in this update.' }
    $meta = $report.meta
    if (-not $meta -or -not $meta.etfDate -or -not $meta.generatedAt) {
        throw 'latest.json is missing meta.etfDate or meta.generatedAt.'
    }
    foreach ($requiredMetaField in @('eventCheckedAt', 'yahooNewsStatus', 'yahooNewsCoverageRate', 'institutionalDate', 'foreignHoldingDate', 'foreignHoldingHistoryDays', 'creditDate', 'tdccDate', 'listedUniverseCount', 'coverageRate', 'activeUpdated', 'activeCoverageRate', 'activeEtfDataComplete', 'activeStaleEtfs', 'quotePhase', 'priceLabel', 'scoringModelVersion', 'financialCurrentPeriod', 'financialCurrentCount', 'financialFallbackCount', 'financialUnavailableCount')) {
        if ($requiredMetaField -notin $meta.PSObject.Properties.Name -or $null -eq $meta.$requiredMetaField) {
            throw "latest.json is missing meta.$requiredMetaField."
        }
    }
    if (-not $meta.PSObject.Properties.Name.Contains('liveDate')) {
        throw 'latest.json is missing meta.liveDate.'
    }
    if ([string]$meta.quotePhase -notin @('close', 'intraday', 'no_live_quote')) {
        throw "Unexpected quotePhase: $($meta.quotePhase)"
    }
    if ($null -eq $meta.liveDate -and [string]$meta.quotePhase -ne 'no_live_quote') {
        throw "null liveDate is only allowed with quotePhase=no_live_quote: $($meta.quotePhase)"
    }
    if ([string]$meta.quotePhase -eq 'no_live_quote' -and $null -ne $meta.liveDate) {
        throw "quotePhase=no_live_quote must have null liveDate: $($meta.liveDate)"
    }
    if ([string]$meta.institutionalSource -notlike 'TWSE T86 direct*') {
        throw "Institutional data is not sourced directly from TWSE T86: $($meta.institutionalSource)"
    }
    if ([int]$meta.institutionalOfficialDays -lt 5) {
        throw "TWSE T86 official history is too short: $($meta.institutionalOfficialDays) days"
    }
    if ([int]$meta.foreignHoldingHistoryDays -lt 11) {
        throw "TWSE foreign-holding history is too short: $($meta.foreignHoldingHistoryDays) valid trading days"
    }
    $todayTaipei = (Get-Date).ToString('yyyy-MM-dd')
    if ([string]$meta.liveDate -eq $todayTaipei -and (Get-Date).TimeOfDay -ge [TimeSpan]::FromHours(13.5833) -and [string]$meta.quotePhase -ne 'close') {
        throw "Current-day quotes were refreshed after 13:35 but were not identified as closing quotes: $($meta.liveFreeze)"
    }
    if (-not [bool]$meta.activeEtfDataComplete -and [int]$meta.bucketA -gt 0) {
        throw "Active ETF same-day coverage is incomplete ($($meta.activeUpdated)/$($meta.activeEtfs)), but report still contains $($meta.bucketA) buy-oriented A-bucket records."
    }
    if (-not $report.macroOverlay -or -not $report.sourcePosture -or -not $report.sectorOverlay) {
        throw 'latest.json is missing macro, source-posture, or sector overlay.'
    }
    if ([string]$meta.scoringModelVersion -ne 'HORIZON_SCORE_V2' -or [string]$report.methodology.primaryRankingHorizon -ne 'medium') {
        throw "Unexpected scoring model: meta=$($meta.scoringModelVersion) primary=$($report.methodology.primaryRankingHorizon)"
    }
    if ([bool]$report.methodology.dataHealthPolicy.affectsScore -or [int]$report.methodology.dataHealthPolicy.hardGate -ne 65) {
        throw 'Data-health policy must remain score-independent with a hard gate of 65.'
    }
    $currentFinancialOrdinal = Get-FinancialPeriodOrdinal -Period ([string]$meta.financialCurrentPeriod)
    if ($null -eq $currentFinancialOrdinal) {
        throw "Invalid current financial period: $($meta.financialCurrentPeriod)"
    }
    $financialCoverageTotal = [int]$meta.financialCurrentCount + [int]$meta.financialFallbackCount + [int]$meta.financialUnavailableCount
    if ($financialCoverageTotal -ne [int]$meta.stockCount) {
        throw "Financial coverage counts do not match stock count: $financialCoverageTotal/$($meta.stockCount)"
    }
    if (-not $report.eventsMeta -or [string]$report.eventsMeta.fetchedAt -ne [string]$eventData.fetchedAt) {
        throw 'latest.json did not consume the events file refreshed in this run.'
    }
    if (-not $report.eventsMeta.sourceStatus -or [int]$report.eventsMeta.totalCount -lt 1) {
        throw 'latest.json is missing validated event-source status or event records.'
    }
    if ([int]$meta.stockCount -lt 350) {
        throw "Listed stock count is unexpectedly low: $($meta.stockCount)"
    }
    $minimumKdCoverage = [math]::Floor([int]$meta.stockCount * 0.90)
    if ([int]$meta.kdCovered -lt $minimumKdCoverage) {
        throw "KD OHLC coverage is unexpectedly low: $($meta.kdCovered)/$($meta.stockCount)"
    }
    $rankingRows = @($report.ranking)
    # Keep validation tokens ASCII-only so Windows PowerShell 5 can parse this
    # UTF-8 script reliably on systems that do not default to UTF-8.
    $validBuckets = @('A', 'B', 'C', 'D')
    $validHoldingStates = @('add', 'hold', 'protect', 'trim', 'exit')
    $missingDecisionRows = @($rankingRows | Where-Object {
        -not $_.entryAction -or -not $_.holdingAction -or -not $_.todayAction -or -not $_.nextCheck -or
        $validBuckets -notcontains [string]$_.bucket -or
        $validHoldingStates -notcontains [string]$_.holdingState -or
        -not (@($_.PSObject.Properties.Name) -contains 'decisionMode') -or
        -not $_.decisionMode -or -not $_.positionReasons -or @($_.positionReasons).Count -lt 1
    })
    if ($missingDecisionRows.Count -gt 0) {
        throw "Position decision fields are missing or invalid for $($missingDecisionRows.Count) stocks."
    }
    $invalidHorizonRows = @($rankingRows | Where-Object {
        $h = $_.horizonScores
        $health = $_.dataHealth
        if (-not $h -or -not $h.short -or -not $h.medium -or -not $h.long -or -not $health) { return $true }
        $shortScore = $h.short.score
        $mediumScore = $h.medium.score
        $longScore = $h.long.score
        $longDataCoverage = $h.long.dataCoverage
        if ($null -eq $shortScore -or $null -eq $mediumScore -or $null -eq $longScore -or $null -eq $longDataCoverage -or $null -eq $health.score) { return $true }
        if ([double]$shortScore -lt 0 -or [double]$shortScore -gt 100 -or [double]$mediumScore -lt 0 -or [double]$mediumScore -gt 100 -or [double]$longScore -lt 0 -or [double]$longScore -gt 100 -or [double]$longDataCoverage -lt 0 -or [double]$longDataCoverage -gt 100 -or [double]$health.score -lt 0 -or [double]$health.score -gt 100) { return $true }
        if ([math]::Abs([double]$_.score - [double]$mediumScore) -gt 0.05 -or [math]::Abs([double]$_.rawScore - [double]$mediumScore) -gt 0.05) { return $true }
        if ([int]$h.long.methodCoverage -ne 85 -or [int]$h.long.missingWeight -ne 15) { return $true }
        if ([bool]$health.affectsScore -or [int]$health.hardGate -ne 65) { return $true }
        $healthProperties = @($health.PSObject.Properties.Name)
        $fundamentals = $_.fundamentals
        if (-not $fundamentals) { return $true }
        $fundamentalProperties = @($fundamentals.PSObject.Properties.Name)
        if ('financialSourceMode' -notin $healthProperties -or 'financialPeriod' -notin $healthProperties -or 'freshnessPenalty' -notin $healthProperties -or 'missingCore' -notin $healthProperties -or 'staleCore' -notin $healthProperties) { return $true }
        if ('financialSourceMode' -notin $fundamentalProperties -or 'financialPeriod' -notin $fundamentalProperties -or 'financialSnapshotSourceFile' -notin $fundamentalProperties) { return $true }
        $sourceMode = [string]$health.financialSourceMode
        if ($sourceMode -notin @('current_official', 'prior_verified_official_snapshot', 'unavailable') -or $sourceMode -ne [string]$fundamentals.financialSourceMode) { return $true }
        if ([string]$health.financialPeriod -ne [string]$fundamentals.financialPeriod) { return $true }
        if ($sourceMode -eq 'current_official' -and [string]$fundamentals.financialPeriod -ne [string]$meta.financialCurrentPeriod) { return $true }
        if ($sourceMode -eq 'prior_verified_official_snapshot') {
            $rowFinancialOrdinal = Get-FinancialPeriodOrdinal -Period ([string]$fundamentals.financialPeriod)
            if ($null -eq $rowFinancialOrdinal -or $currentFinancialOrdinal - $rowFinancialOrdinal -lt 0 -or $currentFinancialOrdinal - $rowFinancialOrdinal -gt 1) { return $true }
            if (-not $fundamentals.financialSnapshotSourceFile -or @($health.staleCore).Count -lt 1 -or [double]$health.freshnessPenalty -le 0) { return $true }
        }
        if ($sourceMode -eq 'current_official' -and [double]$health.freshnessPenalty -ne 0) { return $true }
        if ($sourceMode -eq 'unavailable' -and $fundamentals.financialPeriod) { return $true }
        return $false
    })
    if ($invalidHorizonRows.Count -gt 0) {
        throw "Horizon-score or data-health contract is invalid for $($invalidHorizonRows.Count) stocks."
    }
    $pendingReviewToken = -join @([char]0x5F85, [char]0x67E5, [char]0x6838)
    $governanceToken = -join @([char]0x6CBB, [char]0x7406)
    $governanceDecisionPattern = [regex]::Escape($pendingReviewToken) + '|' + [regex]::Escape($governanceToken)
    $governanceOverrideRows = @($rankingRows | Where-Object {
        $_.PSObject.Properties.Name -contains 'governance' -or
        [string]$_.entryAction -match $governanceDecisionPattern -or
        [string]$_.holdingAction -match $governanceDecisionPattern
    })
    if ($governanceOverrideRows.Count -gt 0) {
        throw "Governance data must not appear in ranking decisions or position actions."
    }

    if ($Publish) {
        Write-Host 'Capturing close-only point-in-time strategy snapshot...'
        $snapshotExitCode = Invoke-NodeLogged -Arguments @(
            $SnapshotCapture,
            '--report',
            $LatestJson,
            '--output-dir',
            (Join-Path $ReportDir 'backtest-snapshots')
        ) -LogPath $logPath
        if ($snapshotExitCode -ne 0) {
            throw "Point-in-time strategy snapshot capture failed. Log: $logPath"
        }
    }

    $etfDate = [datetime]::ParseExact([string]$meta.etfDate, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
    $dateSlug = $etfDate.ToString('yyyyMMdd')
    $datedFiles = @(
        "professional-screen-report/full-professional-ranking-$dateSlug.csv",
        "professional-screen-report/full-professional-screen-$dateSlug.html",
        "professional-screen-report/full-professional-screen-$dateSlug.json"
    )
    foreach ($relativePath in $datedFiles) {
        if (-not (Test-Path (Join-Path $RepoRoot $relativePath))) {
            throw "Dated output is missing: $relativePath"
        }
    }
    $backtestSnapshotRelative = "professional-screen-report/backtest-snapshots/full-professional-screen-$dateSlug.json"
    $backtestSnapshotPath = Join-Path $RepoRoot $backtestSnapshotRelative.Replace('/', '\')
    $generatedFiles = @($datedFiles)
    if (Test-Path -LiteralPath $backtestSnapshotPath) {
        $generatedFiles += $backtestSnapshotRelative
    }

    Copy-Item $LatestHtml $IndexHtml -Force
    $latestHash = (Get-FileHash $LatestHtml -Algorithm SHA256).Hash
    $indexHash = (Get-FileHash $IndexHtml -Algorithm SHA256).Hash
    if ($latestHash -ne $indexHash) { throw 'index.html does not match latest.html.' }

    $indexContent = Get-Content $IndexHtml -Raw -Encoding utf8
    $decisionTimingToken = -join @([char]0x5224, [char]0x65B7, [char]0x6642, [char]0x9EDE, [char]0xFF5C)
    foreach ($marker in @('INTERNATIONAL_CONTEXT_V1', 'internationalContext', 'quickGuide', 'checkPublishedUpdate', 'LIVE_QUOTE_REFRESH_V1', 'refreshLiveQuotes', 'liveQuoteStatus', 'data-live-quote-price', 'POSITION_LIVE_OBSERVATION_V1', 'data-live-observation', 'POSITION_ZONE_CHART_V1', 'data-position-zone-chart', 'NEWS_PRICING_RADAR_V1', 'NEWS_BREAKOUT_RADAR_V1', 'newsPricingRadar', 'data-news-breakout-radar', 'ETF_INCOME_PLANNER_V1', 'etfIncomePlanner', 'etfi-data', 'etfi-capital', $decisionTimingToken, 'top30TableWrap', 'fullTableWrap', 'es-kd', 'stochasticPoints', 'positionDecisionSummary', 'quotePhaseBanner', 'financialCoverageBanner', 'horizon-score-strip', 'score-tabs', 'scoreTabPanel', 'cross-horizon-reading', 'long-coverage-note', 'table-sort-button', 'data-table-sort', 'dataCoverage', 'financialSourceMode', 'freshnessPenalty', 'todayAction', 'nextCheck', [string]$meta.etfDate)) {
        if (-not $indexContent.Contains($marker)) { throw "index.html is missing validation marker: $marker" }
    }

    $currentReportFingerprint = Get-ReportFingerprint -Path $LatestJson
    if (-not $currentReportFingerprint) {
        throw 'Unable to calculate the current report fingerprint.'
    }
    $dataChanged = -not $previousReportFingerprint -or $previousReportFingerprint -ne $currentReportFingerprint

    $allowedPaths = @('index.html', 'professional-screen-report/latest.json', 'etf-income-planner.js', 'news-pricing-radar.js') + $generatedFiles
    $allowedPrefixes = @('professional-screen-report/events/', 'professional-screen-report/backtest-snapshots/')
    $changedPaths = @(Get-ChangedPaths)
    $unexpected = @($changedPaths | Where-Object {
        $path = $_
        if ($path -in $allowedPaths) { return $false }
        foreach ($prefix in $allowedPrefixes) {
            if ($path -like "$prefix*" -or $path -eq $prefix.TrimEnd('/')) { return $false }
        }
        return $true
    })
    if ($unexpected.Count -gt 0) {
        # Keep this gate fail-closed, but make the recovery path explicit so a
        # local QA screenshot dropped into the repo root does not look like a
        # generator defect. Never delete unrelated user work automatically.
        $statusLines = @(Invoke-Git -Arguments @('status', '--porcelain=v1'))
        $untrackedUnexpected = @($statusLines | Where-Object { $_ -like '?? *' } | ForEach-Object {
            $_.Substring(3).Trim('"').Replace('\', '/')
        } | Where-Object { $_ -in $unexpected })
        $hint = ''
        if ($untrackedUnexpected.Count -gt 0) {
            $hint = ' Hint: untracked local artifacts are not pipeline outputs. Move QA screenshots under output/ and keep repo-root image files ignored via .gitignore (LOCAL_QA_ARTIFACT_IGNORE_V1); do not delete unrelated user work.'
        }
        throw "Generator changed unexpected files: $($unexpected -join ', ').$hint"
    }

    $gitAddPaths = @('index.html', 'professional-screen-report/latest.json', 'professional-screen-report/events/latest-events.json') + $generatedFiles
    $commit = $null
    $publishStatus = 'validated'
    if ($Publish -and $changedPaths.Count -gt 0) {
        Write-Host 'Publishing refreshed report to GitHub Pages...'
        Wait-GitHubPagesQueueIdle
        Invoke-Git -Arguments (@('add', '--') + $gitAddPaths) | Out-Null
        $stagedCheck = & git diff --cached --check 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Pre-commit validation failed:`n$($stagedCheck -join "`n")"
        }
        $commitTime = (Get-Date).ToString('yyyy-MM-dd HH:mm')
        Invoke-Git -Arguments @('commit', '-m', "Refresh professional stock screen at $commitTime") | Out-Null
        $commit = (Invoke-Git -Arguments @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
        $branch = (Invoke-Git -Arguments @('branch', '--show-current') | Select-Object -First 1).Trim()
        Invoke-Git -Arguments @('push', 'origin', $branch) | Out-Null
        Test-LiveReport -ExpectedCommit $commit -ExpectedEtfDate ([string]$meta.etfDate)
        Write-Host "GitHub Pages published commit $commit."
        $publishStatus = 'published'
        # Keep an immutable run tag for audit without blocking later same-day refreshes.
        $publicationStamp = (Get-Date).ToString('yyyyMMdd-HHmmss')
        $publishedTag = "published/$publicationStamp"
        Invoke-Git @('tag', $publishedTag, $commit) | Out-Null
        try {
            Invoke-Git @('push', 'origin', $publishedTag) | Out-Null
        }
        catch {
            Write-Warning "Failed to push publication audit tag '$publishedTag': $_"
        }

    }
    elseif ($Publish) {
        throw 'Refresh completed but did not produce a publishable checked-at timestamp change.'
    }

    if ($Publish) {
        $headAfterPublish = (Invoke-Git -Arguments @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
        $originAfterPublish = (Invoke-Git -Arguments @('rev-parse', 'origin/main') | Select-Object -First 1).Trim()
        $remainingChanges = @(Get-ChangedPaths)
        if ($headAfterPublish -ne $originAfterPublish -or $remainingChanges.Count -gt 0) {
            throw "Publish verification failed. HEAD=$headAfterPublish origin/main=$originAfterPublish remaining=$($remainingChanges -join ', ')"
        }
    }

    $topThree = @($report.topThree | Select-Object -First 3 | ForEach-Object {
        "$($_.code) $($_.name) [$($_.action)] $($_.score)"
    })
    Write-Output "STATUS=$publishStatus"
    Write-Output "CHECKED_AT=$checkedAt"
    Write-Output "DATA_CHANGED=$($dataChanged.ToString().ToLowerInvariant())"
    Write-Output "REPORT_FINGERPRINT=$currentReportFingerprint"
    Write-Output "ETF_DATE=$($meta.etfDate)"
    Write-Output "INSTITUTIONAL_DATE=$($meta.institutionalDate)"
    Write-Output "FOREIGN_HOLDING_DATE=$($meta.foreignHoldingDate)"
    Write-Output "FOREIGN_HOLDING_HISTORY_DAYS=$($meta.foreignHoldingHistoryDays)"
    Write-Output "CREDIT_DATE=$($meta.creditDate)"
    Write-Output "TDCC_DATE=$($meta.tdccDate)"
    Write-Output "MARKET_DATE=$($meta.marketDate)"
    Write-Output "STOCK_COUNT=$($meta.stockCount)"
    Write-Output "TOP3=$($topThree -join ' | ')"
    if ($commit) { Write-Output "COMMIT=$commit" }
    if ($publishedTag) { Write-Output "PUBLISHED_TAG=$publishedTag" }
    if ($Publish) { Write-Output "LIVE_URL=$LiveUrl" }
    Write-Output "LOG=$logPath"
}
catch {
    # The source event file is only replaceable after the refresh command has
    # actually started. A preflight failure (for example a dirty worktree)
    # must leave the prior checked-in event file untouched.
    if (-not $reportGenerationCompleted -and $eventRefreshStarted) {
        if ($latestEventsExistedBeforeRun -and $null -ne $latestEventsBytesBeforeRun) {
            [IO.File]::WriteAllBytes($LatestEventsJson, $latestEventsBytesBeforeRun)
        }
        elseif (Test-Path -LiteralPath $LatestEventsJson) {
            Remove-Item -LiteralPath $LatestEventsJson -Force
        }
    }
    throw
}
finally {
    Pop-Location
}
