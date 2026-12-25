[CmdletBinding()]
param(
    [switch]$SkipOpenCode,
    [switch]$RequireCli,
    [switch]$SkipLive,
    [switch]$AllowDirty,
    [int]$PagesTimeoutSeconds = 900
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$LiveUrl = 'https://fricachai.github.io/pro_ranking/'
$PagesWorkflow = 'deploy-pages.yml'

function Assert-Command {
    param([Parameter(Mandatory)][string]$Name)
    $command = Get-Command $Name -ErrorAction SilentlyContinue
    if (-not $command) { throw "Required command not found: $Name" }
    return $command
}

function Get-FinancialPeriodOrdinal {
    param([AllowNull()][string]$Period)
    if ([string]::IsNullOrWhiteSpace($Period) -or $Period -notmatch '^(\d{4})Q([1-4])$') { return $null }
    return ([int]$Matches[1] * 4) + [int]$Matches[2]
}

function Invoke-Checked {
    param(
        [Parameter(Mandatory)][string]$Name,
        [Parameter(Mandatory)][string[]]$Arguments
    )
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $Name @Arguments 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }
    if ($exitCode -ne 0) {
        throw "$Name $($Arguments -join ' ') failed:`n$($output -join "`n")"
    }
    return @($output)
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

$requiredFiles = @(
    'AGENTS.md',
    'OPENCODE_HANDOFF.md',
    'README.md',
    'opencode.json',
    '.opencode/commands/update-report.md',
    '.opencode/commands/update-report-status.md',
    '.opencode/commands/implement-horizon-ui.md',
    '.opencode/commands/continue-codex-handoff.md',
    '.github/workflows/deploy-pages.yml',
    'fetch-events.js',
    'full-professional-stock-screen.js',
    'early-signals.js', 'early-ui.js', 'early-signals.css', 'scripts/Test-EarlySignals.js',
    'price-guide.js',
    'scripts/Test-PriceGuide.js',
    'price-patterns.js',
    'price-pattern-ui.js',
    'price-pattern.css',
    'price-pattern.html',
    'price-pattern-dialog.html',
    'scripts/Test-PricePatterns.js',
    'etf-income-planner.js',
    'news-pricing-radar.js',
    'scripts/Invoke-OpenCodeDailyUpdate.ps1',
    'scripts/Sync-OpenCodeObsidianHandoff.ps1',
    'scripts/Test-OpenCodeHandoff.ps1',
    'scripts/Invoke-ProfessionalScreenUpdateCommand.ps1',
    'scripts/Start-ProfessionalScreenUpdate.ps1',
    'scripts/Run-ProfessionalScreenUpdate.ps1',
    'scripts/Get-ProfessionalScreenUpdateStatus.ps1',
    'scripts/Update-ProfessionalScreen.ps1',
    'scripts/Capture-HorizonBacktestSnapshot.js',
    'scripts/Backtest-HorizonStrategy.js',
    'scripts/Test-ProfessionalScreenFetchResilience.js',
    'scripts/Test-PositionDecisionRules.js',
    'scripts/Test-ProfessionalScreenPowerShellBoundary.ps1',
    'STRATEGY_VALIDATION.md',
    'professional-screen-report/latest.json',
    'professional-screen-report/events/latest-events.json',
    'index.html'
)

foreach ($relativePath in $requiredFiles) {
    if (-not (Test-Path (Join-Path $RepoRoot $relativePath))) {
        throw "Required handoff file is missing: $relativePath"
    }
}

foreach ($relativePath in @(
    'scripts/Invoke-OpenCodeDailyUpdate.ps1',
    'scripts/Test-OpenCodeHandoff.ps1',
    'scripts/Invoke-ProfessionalScreenUpdateCommand.ps1',
    'scripts/Start-ProfessionalScreenUpdate.ps1',
    'scripts/Run-ProfessionalScreenUpdate.ps1',
    'scripts/Get-ProfessionalScreenUpdateStatus.ps1',
    'scripts/Update-ProfessionalScreen.ps1',
    'scripts/Test-ProfessionalScreenPowerShellBoundary.ps1'
)) {
    $scriptPath = Join-Path $RepoRoot $relativePath
    $nonAsciiByte = [IO.File]::ReadAllBytes($scriptPath) | Where-Object { $_ -gt 127 } | Select-Object -First 1
    if ($null -ne $nonAsciiByte) {
        throw "Windows PowerShell 5.1 compatibility requires an ASCII-only script: $relativePath"
    }
    $parseTokens = $null
    $parseErrors = $null
    [System.Management.Automation.Language.Parser]::ParseFile($scriptPath, [ref]$parseTokens, [ref]$parseErrors) | Out-Null
    if ($parseErrors.Count -gt 0) {
        throw "PowerShell syntax validation failed for ${relativePath}: $($parseErrors[0])"
    }
}

$governanceRuleMarker = 'GOVERNANCE_EXCLUSION_RULE_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md', '.opencode/commands/update-report-status.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($governanceRuleMarker)) {
        throw "Governance exclusion rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$intradayRuleMarker = 'INTRADAY_REFRESH_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md', '.opencode/commands/update-report-status.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($intradayRuleMarker)) {
        throw "Intraday refresh rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$refreshTimestampRuleMarker = 'REFRESH_TIMESTAMP_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md', '.opencode/commands/update-report-status.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($refreshTimestampRuleMarker)) {
        throw "Refresh timestamp rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$optionalYahooRuleMarker = 'OPTIONAL_YAHOO_NEWS_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($optionalYahooRuleMarker)) {
        throw "Optional Yahoo news rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$strategyValidationMarker = 'STRATEGY_VALIDATION_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($strategyValidationMarker)) {
        throw "Strategy validation rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$positionActionPriorityMarker = 'POSITION_ACTION_PRIORITY_V2'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($positionActionPriorityMarker)) {
        throw "Position action priority rule is missing from the handoff surface: $relativePath"
    }
}

$horizonUiHandoffMarker = 'OPENCODE_HORIZON_UI_HANDOFF_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/implement-horizon-ui.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($horizonUiHandoffMarker)) {
        throw "Horizon UI handoff rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$buildFullAccessMarker = 'OPENCODE_BUILD_FULL_ACCESS_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($buildFullAccessMarker)) {
        throw "Build full-access rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$obsidianAutoreadMarker = 'OBSIDIAN_AUTOREAD_V1'
foreach ($relativePath in @('AGENTS.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($obsidianAutoreadMarker)) {
        throw "Obsidian auto-read rule is missing from the OpenCode handoff surface: $relativePath"
    }
}

$pagesDeploymentLoopMarker = 'PAGES_DEPLOYMENT_LOOP_GUARD_V1'
foreach ($relativePath in @('AGENTS.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($pagesDeploymentLoopMarker)) {
        throw "Pages deployment-loop guard is missing from the OpenCode handoff surface: $relativePath"
    }
}

$pagesWorkflowMarker = 'PAGES_WORKFLOW_V1'
$preflightBypassMarker = 'PREFLIGHT_BYPASS_GUARD_V1'
foreach ($relativePath in @('AGENTS.md', 'README.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($pagesWorkflowMarker) -or -not $ruleContent.Contains($preflightBypassMarker)) {
        throw "Pages workflow or preflight-bypass guard is missing from the handoff surface: $relativePath"
    }
}

$pagesWorkflowContent = Get-Content -LiteralPath (Join-Path $RepoRoot '.github/workflows/deploy-pages.yml') -Raw -Encoding utf8
foreach ($requiredWorkflowToken in @('PAGES_WORKFLOW_V1', 'cancel-in-progress: false', 'actions/deploy-pages@v5', 'timeout: 900000')) {
    if (-not $pagesWorkflowContent.Contains($requiredWorkflowToken)) {
        throw "Explicit Pages workflow safeguard is missing: $requiredWorkflowToken"
    }
}

$openCodeConfig = Get-Content -LiteralPath (Join-Path $RepoRoot 'opencode.json') -Raw -Encoding utf8 | ConvertFrom-Json
$openCodeInstructions = @($openCodeConfig.instructions)
if ($openCodeInstructions -notcontains 'OPENCODE_HANDOFF.md' -or -not ($openCodeInstructions | Where-Object { $_ -match 'pro_ranking.*SOP\.md$' })) {
    throw 'OpenCode config must auto-load the repository handoff and the pro_ranking Obsidian SOP.'
}
$buildBashPermissions = $openCodeConfig.agent.build.permission.bash
$buildBashDefault = if ($buildBashPermissions -is [string]) { [string]$buildBashPermissions } else { [string]$buildBashPermissions.PSObject.Properties['*'].Value }
if ($buildBashDefault -ne 'allow' -or [string]$openCodeConfig.agent.build.permission.external_directory -ne 'allow') {
    throw 'OpenCode Build must allow autonomous project repair and external project work.'
}

foreach ($relativePath in @('.opencode/commands/update-report.md', '.opencode/commands/update-report-status.md')) {
    $commandContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if ($commandContent -notmatch '(?mi)^agent\s*:\s*build\s*$' -or $commandContent -notmatch 'BUILD_BASH_DAILY_UPDATE_V1') {
        throw "OpenCode update commands must explicitly select the Build primary agent: $relativePath"
    }
}

$updateCommand = Get-Content -LiteralPath (Join-Path $RepoRoot '.opencode/commands/update-report.md') -Raw -Encoding utf8
if ($updateCommand -notmatch 'Start-ProfessionalScreenUpdate\.ps1' -or $updateCommand -notmatch 'Get-ProfessionalScreenUpdateStatus\.ps1 -WaitSeconds 60' -or $updateCommand -notmatch 'FINAL_RESULT_READY=true' -or $updateCommand -notmatch 'DATA_CHANGED=false' -or $updateCommand -notmatch 'INTRADAY_REFRESH_V1' -or $updateCommand -notmatch 'OPENCODE_PROGRESS_OUTPUT_V3') {
    throw 'The update command must use the visible sequential Start/Status workflow with a verified terminal result packet.'
}
$statusScript = Get-Content -LiteralPath (Join-Path $RepoRoot 'scripts/Get-ProfessionalScreenUpdateStatus.ps1') -Raw -Encoding utf8
if ($statusScript -notmatch 'FINAL_RESULT_READY=true' -or $statusScript -notmatch 'FINAL_STATUS' -or $statusScript -notmatch 'FINAL_RESULT_SOURCE=RUN_LOG_AND_STATE' -or $statusScript -notmatch 'Write-TerminalResult') {
    throw 'The status script must emit a machine-readable terminal result packet.'
}
$statusCommand = Get-Content -LiteralPath (Join-Path $RepoRoot '.opencode/commands/update-report-status.md') -Raw -Encoding utf8
if ($statusCommand -notmatch 'Get-ProfessionalScreenUpdateStatus\.ps1 -WaitSeconds 60' -or $statusCommand -notmatch 'FINAL_RESULT_READY=true' -or $statusCommand -notmatch 'OPENCODE_PROGRESS_OUTPUT_V3') {
    throw 'The status command must use 60-second polling and require the terminal result packet.'
}
$horizonUiCommand = Get-Content -LiteralPath (Join-Path $RepoRoot '.opencode/commands/implement-horizon-ui.md') -Raw -Encoding utf8
if ($horizonUiCommand -notmatch '(?mi)^agent\s*:\s*build\s*$' -or $horizonUiCommand -notmatch 'OPENCODE_HORIZON_UI_HANDOFF_V1') {
    throw 'The horizon UI command must select the full-access Build primary agent and retain its task marker.'
}

$node = Assert-Command -Name 'node'
$git = Assert-Command -Name 'git'
$gh = Assert-Command -Name 'gh'
$openCodeCli = Get-Command opencode -ErrorAction SilentlyContinue
$desktopCandidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\@opencode-aidesktop\OpenCode.exe'),
    (Join-Path $env:LOCALAPPDATA 'Programs\OpenCode\OpenCode.exe')
)
$openCodeDesktop = $desktopCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if ($RequireCli -and -not $openCodeCli) {
    throw 'OpenCode Desktop is not the same as the opencode CLI. The CLI is required for non-interactive PowerShell automation.'
}
if (-not $SkipOpenCode -and -not $openCodeCli -and -not $openCodeDesktop) {
    throw 'OpenCode was not found as either a CLI command or a Desktop installation.'
}

$nodeVersion = (& $node.Source --version).Trim()
$nodeMajor = [int](($nodeVersion -replace '^v', '').Split('.')[0])
if ($nodeMajor -lt 18) { throw "Node.js 18 or newer is required. Found: $nodeVersion" }

foreach ($relativePath in @('early-signals.js','early-ui.js','scripts/Test-EarlySignals.js','price-guide.js', 'scripts/Test-PriceGuide.js', 'price-patterns.js', 'price-pattern-ui.js', 'scripts/Test-PricePatterns.js', 'international-context.js', 'international-ui.js', 'scripts/Test-InternationalContext.js', 'fetch-events.js', 'full-professional-stock-screen.js', 'etf-income-planner.js', 'news-pricing-radar.js', 'scripts/Capture-HorizonBacktestSnapshot.js', 'scripts/Backtest-HorizonStrategy.js', 'scripts/Test-ProfessionalScreenFetchResilience.js', 'scripts/Test-PositionDecisionRules.js')) {
    Invoke-Checked -Name $node.Source -Arguments @('--check', (Join-Path $RepoRoot $relativePath)) | Out-Null
}
Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-ProfessionalScreenFetchResilience.js')) | Out-Null
Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-PositionDecisionRules.js')) | Out-Null
Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-PricePatterns.js')) | Out-Null
Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-EarlySignals.js')) | Out-Null
Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-PriceGuide.js')) | Out-Null
Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-InternationalContext.js')) | Out-Null
Invoke-Checked -Name 'powershell.exe' -Arguments @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $RepoRoot 'scripts/Test-ProfessionalScreenPowerShellBoundary.ps1')) | Out-Null

$generatorContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'full-professional-stock-screen.js') -Raw -Encoding utf8
$liveQuoteUiContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'international-ui.js') -Raw -Encoding utf8
$liveTradeLabel = -join @([char]0x6210, [char]0x4EA4, [char]0x50F9)
$decisionTimingToken = -join @([char]0x5224, [char]0x65B7, [char]0x6642, [char]0x9EDE, [char]0xFF5C)
foreach ($requiredLiveQuoteToken in @('LIVE_QUOTE_REFRESH_V1', 'const LIVE_QUOTE_REFRESH_MS = 20000;', '/api/twse-quote', 'data-live-quote-price', 'data-live-quote-stamp', 'document.visibilityState', 'AbortController', "row.market === 'TPEX' ? 'otc' : 'tse'")) {
    if (-not $liveQuoteUiContent.Contains($requiredLiveQuoteToken)) {
        throw "Live quote refresh safeguard is missing: $requiredLiveQuoteToken"
    }
}
foreach ($requiredLiveObservationToken in @('const LIVE_OBSERVATION_MAX_AGE_SECONDS = 90;', "quote.kind !== '$liveTradeLabel'", 'quote.date !== today()', '13 * 3600 + 30 * 60')) {
    if (-not $liveQuoteUiContent.Contains($requiredLiveObservationToken)) {
        throw "Intraday observation safeguard is missing: $requiredLiveObservationToken"
    }
}
foreach ($requiredPositionDomToken in @('POSITION_LIVE_OBSERVATION_V1', 'position-live-observation', $decisionTimingToken)) {
    if (-not $generatorContent.Contains($requiredPositionDomToken)) {
        throw "Position-card observation UI is missing: $requiredPositionDomToken"
    }
}
foreach ($requiredZoneChartToken in @('POSITION_ZONE_CHART_V1', 'position-zone-chart', 'data-position-zone-chart', 'positionZoneChartHtml')) {
    if (-not $generatorContent.Contains($requiredZoneChartToken)) {
        throw "Position-card zone chart UI is missing: $requiredZoneChartToken"
    }
}
$etfIncomePlannerContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'etf-income-planner.js') -Raw -Encoding utf8
foreach ($requiredEtfiToken in @('ETF_INCOME_PLANNER_V1', 'classifyFrequency', "prefix === 'M'", 'planBestThree', 'renderEtfIncomePlanner', 'etfi-data')) {
    if (-not $etfIncomePlannerContent.Contains($requiredEtfiToken)) {
        throw "ETF income planner module is missing contract token: $requiredEtfiToken"
    }
}
foreach ($requiredEtfiGeneratorToken in @('etfIncomePlanner.renderEtfIncomePlanner', 'etfIncomePlanner.styles', 'etfIncomePlanner.computeEtfIncomeData', 'etfIncomePlanner.buildCandidateUniverse')) {
    if (-not $generatorContent.Contains($requiredEtfiGeneratorToken)) {
        throw "ETF income planner integration is missing from generator: $requiredEtfiGeneratorToken"
    }
}
foreach ($requiredEtfiRuleToken in @('ETF_INCOME_PLANNER_V1', 'etfIncomePlanner')) {
    if (-not $generatorContent.Contains($requiredEtfiRuleToken)) {
        throw "ETF income planner marker is missing from generator: $requiredEtfiRuleToken"
    }
}
$pricingRadarContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'news-pricing-radar.js') -Raw -Encoding utf8
foreach ($requiredPricingRadarToken in @('NEWS_PRICING_RADAR_V1', 'NEWS_BREAKOUT_RADAR_V1', 'computeStockPricing', 'computeStockRadar', 'summarizePricingRadar', 'renderPricingRadar', 'analyzeNewsPricing', 'volumeFeatures', 'breakoutFeatures', 'detectStage', 'classifyBreakout', 'scoreCapital', 'scoreTechnical', 'scoreRelative', 'observationScore')) {
    if (-not $pricingRadarContent.Contains($requiredPricingRadarToken)) {
        throw "News pricing radar module is missing contract token: $requiredPricingRadarToken"
    }
}
foreach ($requiredPricingRadarIntegration in @('newsPricingRadar.summarizePricingRadar', 'newsPricingRadar.styles', 'newsPricingRadar.renderPricingRadar', 'NEWS_PRICING_RADAR_V1', 'pricingRadar,')) {
    if (-not $generatorContent.Contains($requiredPricingRadarIntegration)) {
        throw "News pricing radar integration is missing from generator: $requiredPricingRadarIntegration"
    }
}
foreach ($relativePath in @('AGENTS.md', 'OPENCODE_HANDOFF.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains('LIVE_QUOTE_REFRESH_V1')) {
        throw "Live quote refresh contract is missing from the handoff surface: $relativePath"
    }
    if (-not $ruleContent.Contains('POSITION_LIVE_OBSERVATION_V1')) {
        throw "Position live-observation contract is missing from the handoff surface: $relativePath"
    }
    if (-not $ruleContent.Contains('POSITION_ZONE_CHART_V1')) {
        throw "Position zone-chart contract is missing from the handoff surface: $relativePath"
    }
    if (-not $ruleContent.Contains('ETF_INCOME_PLANNER_V1')) {
        throw "ETF income planner contract is missing from the handoff surface: $relativePath"
    }
    if (-not $ruleContent.Contains('NEWS_PRICING_RADAR_V1')) {
        throw "News pricing radar contract is missing from the handoff surface: $relativePath"
    }
    if (-not $ruleContent.Contains('NEWS_BREAKOUT_RADAR_V1')) {
        throw "News breakout radar contract is missing from the handoff surface: $relativePath"
    }
}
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

$autonomousRepairMarker = 'OPENCODE_AUTONOMOUS_REPAIR_V1'
foreach ($relativePath in @('AGENTS.md', 'OPENCODE_HANDOFF.md', '.opencode/commands/update-report.md', '.opencode/commands/update-report-status.md')) {
    $ruleContent = Get-Content -LiteralPath (Join-Path $RepoRoot $relativePath) -Raw -Encoding utf8
    if (-not $ruleContent.Contains($autonomousRepairMarker)) {
        throw "Autonomous OpenCode repair rule is missing from the handoff surface: $relativePath"
    }
}
foreach ($requiredFetchResilienceToken in @(
    'const FETCH_DEFAULT_ATTEMPTS = 4',
    'const FETCH_TIMEOUT_MS = 30000',
    'AbortController',
    'async function runRequiredTasks(',
    'function startRequiredTask(',
    'function unwrapRequiredTask(',
    'const REQUIRED_SOURCE_CONCURRENCY = 3',
    'TPEX daily close quotes',
    'GENERATOR_ERROR '
)) {
    if (-not $generatorContent.Contains($requiredFetchResilienceToken)) {
        throw "Fetch resilience safeguard is missing: $requiredFetchResilienceToken"
    }
}
foreach ($requiredPositionDecisionToken in @(
    'const strongPriceConfirmation',
    'decisionMode = ''strong''',
    'positionReasons',
    'record.live?.isLimitUp',
    'technicalBreak && (etfBreak || foreignBreak || trustBreak)'
)) {
    if (-not $generatorContent.Contains($requiredPositionDecisionToken)) {
        throw "Position decision safeguard is missing: $requiredPositionDecisionToken"
    }
}
foreach ($requiredT86Token in @(
    'const T86_LOOKBACK_CALENDAR_DAYS = 45',
    'const T86_REQUIRED_OFFICIAL_DAYS = 20',
    'const T86_MAX_PASSES = 3',
    'const T86_REQUEST_DELAY_MS = 700',
    'fetchJson(url, REQUIRED_SOURCE_ATTEMPTS',
    'label: ''TWSE T86 '' + iso',
    'TWSE T86 history is incomplete'
)) {
    if (-not $generatorContent.Contains($requiredT86Token)) {
        throw "T86 fetch safeguard is missing: $requiredT86Token"
    }
}

$eventFetcherContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'fetch-events.js') -Raw -Encoding utf8
foreach ($requiredEventFetcherToken in @('async function mapLimit(', 'mapLimit(codes, CONFIG.newsConcurrency', 'rateLimitedStocks', 'EVENTS_NEWS_BUDGET_MS', 'budgetExhaustedStocks', "status !== 'complete'")) {
    if (-not $eventFetcherContent.Contains($requiredEventFetcherToken)) {
        throw "Event refresh safeguard is missing: $requiredEventFetcherToken"
    }
}

$updaterContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'scripts/Update-ProfessionalScreen.ps1') -Raw -Encoding utf8
foreach ($requiredNodeRunnerToken in @('function Invoke-NodeLogged', 'Invoke-NodeLogged -Arguments', 'Node stderr is retained in the run log')) {
    if (-not $updaterContent.Contains($requiredNodeRunnerToken)) {
        throw "Node runner safeguard is missing: $requiredNodeRunnerToken"
    }
}
if (-not $updaterContent.Contains('[int]$PagesTimeoutSeconds = 900')) {
    throw 'Pages publication timeout must allow at least the 900-second controlled verification window.'
}
foreach ($requiredPagesSafeguardToken in @('DO NOT cancel active runs or use the legacy Pages build API', 'Wait-GitHubPagesQueueIdle', 'deploy-pages.yml', 'gh run rerun', 'one controlled failed-job rerun', 'PAGES_AUDIT_STATUS=')) {
    if (-not $updaterContent.Contains($requiredPagesSafeguardToken)) {
        throw "Pages deployment safeguard is missing: $requiredPagesSafeguardToken"
    }
}
$strategyUpdaterContentTokens = @('Capture-HorizonBacktestSnapshot.js', 'backtest-snapshots', 'quotePhase')
foreach ($requiredStrategyUpdaterToken in $strategyUpdaterContentTokens) {
    if (-not $updaterContent.Contains($requiredStrategyUpdaterToken)) {
        throw "Strategy snapshot safeguard is missing: $requiredStrategyUpdaterToken"
    }
}
foreach ($requiredIntradayToken in @(
    'function Get-ReportFingerprint',
    "publishStatus = 'validated'",
    'DATA_CHANGED=',
    'published/$publicationStamp',
    'eventCheckedAt',
    "Yahoo news source status is invalid"
)) {
    if (-not $updaterContent.Contains($requiredIntradayToken)) {
        throw "Intraday refresh safeguard is missing: $requiredIntradayToken"
    }
}
foreach ($forbiddenDateLockToken in @(
    'STATUS=snapshot_locked',
    'tag -l $snapshotTag'
)) {
    if ($updaterContent.Contains($forbiddenDateLockToken)) {
        throw "Date-only snapshot lock still blocks intraday refresh: $forbiddenDateLockToken"
    }
}
$runnerContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'scripts/Run-ProfessionalScreenUpdate.ps1') -Raw -Encoding utf8
foreach ($requiredRunnerToken in @("updaterStatus -ne 'published'", 'Add-Content -LiteralPath $RunLogPath')) {
    if (-not $runnerContent.Contains($requiredRunnerToken)) {
        throw "Background runner safeguard is missing: $requiredRunnerToken"
    }
}
$controllerContent = Get-Content -LiteralPath (Join-Path $RepoRoot 'scripts/Invoke-ProfessionalScreenUpdateCommand.ps1') -Raw -Encoding utf8
foreach ($requiredControllerToken in @('CONTROLLED_UPDATE_WAITING=true', 'UPDATE_STAGE=preflight_passed', 'UPDATE_STAGE=background_started', 'UPDATE_PROGRESS=', 'still_running elapsed_seconds=', 'UPDATE_STAGE=terminal_', 'Write-NewProgressLines', 'worker stopped before terminal state')) {
    if (-not $controllerContent.Contains($requiredControllerToken)) {
        throw "Single-shell update controller safeguard is missing: $requiredControllerToken"
    }
}
if ($controllerContent -match 'Get-ProfessionalScreenUpdateStatus\.ps1') {
    throw 'The single-shell update controller must stream its own state and log; it must not invoke the separate status command.'
}

Push-Location $RepoRoot
try {
    $branch = (Invoke-Checked -Name $git.Source -Arguments @('branch', '--show-current') | Select-Object -First 1).Trim()
    if ($branch -ne 'main') { throw "Expected branch main. Found: $branch" }

    $remoteUrl = (Invoke-Checked -Name $git.Source -Arguments @('remote', 'get-url', 'origin') | Select-Object -First 1).Trim()
    if ($remoteUrl -notmatch 'github\.com[/:]fricachai/pro_ranking(?:\.git)?$') {
        throw "Unexpected origin remote: $remoteUrl"
    }

    $changes = @(Invoke-Checked -Name $git.Source -Arguments @('status', '--porcelain=v1'))
    if (-not $AllowDirty -and $changes.Count -gt 0) {
        throw 'Working tree is not clean. Handoff automation intentionally refuses to overwrite existing work.'
    }

    Invoke-Checked -Name $gh.Source -Arguments @('auth', 'status') | Out-Null

    $openCodeMode = 'skipped'
    $openCodeVersion = $null
    if (-not $SkipOpenCode -and $openCodeCli) {
        $openCodeMode = if ($openCodeDesktop) { 'cli+desktop' } else { 'cli' }
        $openCodeVersion = (Invoke-Checked -Name $openCodeCli.Source -Arguments @('--version') | Select-Object -First 1).Trim()
        Invoke-Checked -Name $openCodeCli.Source -Arguments @('auth', 'list') | Out-Null
    }
    elseif (-not $SkipOpenCode -and $openCodeDesktop) {
        $openCodeMode = 'desktop'
        $openCodeVersion = (Get-Item -LiteralPath $openCodeDesktop).VersionInfo.ProductVersion
    }

    $config = Get-Content -LiteralPath (Join-Path $RepoRoot 'opencode.json') -Raw -Encoding utf8 | ConvertFrom-Json
    $projectPermissionProperty = $config.PSObject.Properties['permission']
    $projectPermission = if ($projectPermissionProperty) { $projectPermissionProperty.Value } else { $null }
    if ($projectPermission -and $projectPermission.PSObject.Properties.Name -contains 'edit' -and [string]$projectPermission.edit -eq 'deny') {
        throw 'opencode.json must not reintroduce a project-level edit deny that limits the global Build capability.'
    }
    if ([string]$config.shell -ne 'powershell.exe' -or $config.tools.bash -ne $true -or [string]$config.agent.build.mode -ne 'primary' -or $config.agent.build.tools.bash -ne $true -or [string]$config.agent.build.permission.edit -ne 'allow' -or [string]$config.agent.build.permission.bash.'*' -ne 'allow' -or [string]$config.agent.build.permission.webfetch -ne 'allow' -or [string]$config.agent.build.permission.external_directory -ne 'allow' -or [string]$config.agent.build.permission.task -ne 'allow' -or [string]$config.agent.build.permission.skill -ne 'allow') {
        throw 'opencode.json must give the Build primary agent the full autonomous-repair profile and define powershell.exe.'
    }

    $report = Get-Content -LiteralPath (Join-Path $RepoRoot 'professional-screen-report/latest.json') -Raw -Encoding utf8 | ConvertFrom-Json
    if ($report.PSObject.Properties['internationalContext']) {
        Invoke-Checked -Name $node.Source -Arguments @((Join-Path $RepoRoot 'scripts/Test-InternationalContext.js'), '--report', (Join-Path $RepoRoot 'professional-screen-report/latest.json')) | Out-Null
    }
    $events = Get-Content -LiteralPath (Join-Path $RepoRoot 'professional-screen-report/events/latest-events.json') -Raw -Encoding utf8 | ConvertFrom-Json
    if (-not $report.meta.etfDate -or -not $report.meta.marketDate -or -not $report.eventsMeta) {
        throw 'latest.json is missing report dates or events metadata.'
    }
    if ([int]$report.meta.foreignHoldingHistoryDays -lt 11) {
        throw "Current report has fewer than 11 valid TWSE foreign-holding trading days: $($report.meta.foreignHoldingHistoryDays)"
    }
    if ($null -eq $report.meta.activeEtfDataComplete -or $null -eq $report.meta.activeCoverageRate -or $null -eq $report.meta.activeStaleEtfs) {
        throw 'Current report is missing active-ETF completeness metadata.'
    }
    if (-not [bool]$report.meta.activeEtfDataComplete -and [int]$report.meta.bucketA -gt 0) {
        throw "Active ETF same-day coverage is incomplete ($($report.meta.activeUpdated)/$($report.meta.activeEtfs)), but report still contains $($report.meta.bucketA) buy-oriented A-bucket records."
    }
    if ([string]$report.meta.scoringModelVersion -ne 'HORIZON_SCORE_V2' -or [string]$report.methodology.primaryRankingHorizon -ne 'medium') {
        throw "Unexpected scoring model: meta=$($report.meta.scoringModelVersion) primary=$($report.methodology.primaryRankingHorizon)"
    }
    if ([bool]$report.methodology.dataHealthPolicy.affectsScore -or [int]$report.methodology.dataHealthPolicy.hardGate -ne 65) {
        throw 'Data-health policy must remain score-independent with a hard gate of 65.'
    }
    foreach ($requiredFinancialMeta in @('financialCurrentPeriod', 'financialCurrentCount', 'financialFallbackCount', 'financialUnavailableCount')) {
        if ($requiredFinancialMeta -notin $report.meta.PSObject.Properties.Name -or $null -eq $report.meta.$requiredFinancialMeta) {
            throw "Current report is missing financial coverage metadata: $requiredFinancialMeta"
        }
    }
    $currentFinancialOrdinal = Get-FinancialPeriodOrdinal -Period ([string]$report.meta.financialCurrentPeriod)
    if ($null -eq $currentFinancialOrdinal) {
        throw "Invalid current financial period: $($report.meta.financialCurrentPeriod)"
    }
    $financialCoverageTotal = [int]$report.meta.financialCurrentCount + [int]$report.meta.financialFallbackCount + [int]$report.meta.financialUnavailableCount
    if ($financialCoverageTotal -ne [int]$report.meta.stockCount) {
        throw "Financial coverage counts do not match stock count: $financialCoverageTotal/$($report.meta.stockCount)"
    }
    $rankingRows = @($report.ranking)
    $invalidHorizonRows = @($rankingRows | Where-Object {
        $h = $_.horizonScores
        $health = $_.dataHealth
        if (-not $_.entryAction -or -not $_.holdingAction -or -not $_.todayAction -or -not $_.nextCheck) { return $true }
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
        if ($sourceMode -eq 'current_official' -and [string]$fundamentals.financialPeriod -ne [string]$report.meta.financialCurrentPeriod) { return $true }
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
        throw "Horizon-score, data-health, or position-action contract is invalid for $($invalidHorizonRows.Count) stocks."
    }
    if (-not $events.fetchedAt -or -not $events.sourceScope -or -not $events.sourceStatus) {
        throw 'latest-events.json is missing source freshness or source-status metadata.'
    }
    if ($events.sourceScope.yahooNews -ne $true -or $events.sourceScope.officialMaterialInfo -ne $true) {
        throw 'The current event file does not include Yahoo news and official material information.'
    }
    if ($events.sourceStatus.yahooNews.PSObject.Properties.Name -contains 'status' -and [string]$events.sourceStatus.yahooNews.status -notin @('complete', 'partial', 'unavailable')) {
        throw "Current Yahoo news status is invalid: $($events.sourceStatus.yahooNews.status)"
    }
    $forbiddenDecisionTerms = @(
        (-join @([char]0x6CBB, [char]0x7406)),
        (-join @([char]0x5F85, [char]0x67E5, [char]0x6838)),
        (-join @([char]0x8A2D, [char]0x8CEA)),
        (-join @([char]0x88C1, [char]0x8655)),
        (-join @([char]0x7533, [char]0x5831, [char]0x9055, [char]0x898F)),
        (-join @([char]0x5167, [char]0x90E8, [char]0x4EBA))
    )
    $forbiddenDecisionPattern = ($forbiddenDecisionTerms | ForEach-Object { [regex]::Escape($_) }) -join '|'
    $governanceDecisionRows = @($report.ranking | Where-Object {
        $_.PSObject.Properties.Name -contains 'governance' -or
        [string]$_.entryAction -match $forbiddenDecisionPattern -or
        [string]$_.holdingAction -match $forbiddenDecisionPattern -or
        ((@($_.rejectionReasons) -join '|') -match $forbiddenDecisionPattern)
    })
    if ($governanceDecisionRows.Count -gt 0) {
        throw "Current report contains governance data in ranking, risk reasons, or position decisions for $($governanceDecisionRows.Count) stocks."
    }

    $head = (Invoke-Checked -Name $git.Source -Arguments @('rev-parse', 'HEAD') | Select-Object -First 1).Trim()
    $origin = (Invoke-Checked -Name $git.Source -Arguments @('rev-parse', 'origin/main') | Select-Object -First 1).Trim()
    if (-not $AllowDirty -and $head -ne $origin) {
        throw "Local HEAD does not match origin/main. HEAD=$head origin/main=$origin"
    }

    if (-not $SkipLive) {
        $deadline = (Get-Date).AddSeconds($PagesTimeoutSeconds)
        $runList = @()
        do {
            $runListRaw = Invoke-Checked -Name $gh.Source -Arguments @('run', 'list', '--commit', $head, '--workflow', $PagesWorkflow, '--limit', '20', '--json', 'databaseId,status,conclusion,createdAt,updatedAt,headSha,name,workflowName,url')
            $runListText = ($runListRaw -join "`n").Trim()
            $runList = if ($runListText) { @(ConvertFrom-Json $runListText) } else { @() }
            $activeRuns = @($runList | Where-Object { $_.status -in @('queued', 'in_progress', 'waiting', 'requested') })
            if ($activeRuns.Count -eq 0) { break }
            Write-Output "PAGES_PREFLIGHT_WAITING=$($activeRuns.Count)"
            Start-Sleep -Seconds 10
        } while ((Get-Date) -lt $deadline)
        if ($activeRuns.Count -gt 0) {
            throw "Pages workflow is still active after $PagesTimeoutSeconds seconds; preflight cannot be bypassed."
        }

        $cacheBust = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
        $response = Invoke-WebRequest -Uri "${LiveUrl}?handoff=$cacheBust" -UseBasicParsing
        if ($response.RawContentStream.CanSeek) { $response.RawContentStream.Position = 0 }
        $memory = New-Object System.IO.MemoryStream
        try {
            $response.RawContentStream.CopyTo($memory)
            $liveBytes = $memory.ToArray()
        }
        finally {
            $memory.Dispose()
        }
        $localText = [IO.File]::ReadAllText((Join-Path $RepoRoot 'index.html')) -replace "`r`n", "`n"
        $localBytes = [System.Text.Encoding]::UTF8.GetBytes($localText)
        $localHash = Get-Sha256Hex -Bytes $localBytes
        $liveText = [System.Text.Encoding]::UTF8.GetString($liveBytes) -replace "`r`n", "`n"
        $liveHash = Get-Sha256Hex -Bytes ([System.Text.Encoding]::UTF8.GetBytes($liveText))
        $liveByteMatch = $localHash -eq $liveHash
        if (-not $liveByteMatch) {
            $latestRun = $runList | Sort-Object createdAt -Descending | Select-Object -First 1
            $runStatus = if ($latestRun) { "$($latestRun.status)/$($latestRun.conclusion)" } else { 'missing' }
            throw "GitHub Pages content is not current. workflow=$runStatus live=$liveHash local=$localHash HEAD=$head"
        }

        $successfulRuns = @($runList | Where-Object { $_.status -eq 'completed' -and $_.conclusion -eq 'success' })
        if ($successfulRuns.Count -gt 0) {
            $pagesAuditStatus = 'complete'
        }
        else {
            $pagesAuditStatus = 'content_live_actions_incomplete'
        }
        Write-Output "PAGES_AUDIT_STATUS=$pagesAuditStatus"
        Write-Output "PAGES_CONTENT_BYTE_MATCH=$liveByteMatch"
        foreach ($marker in @('es-kd','stochasticPoints','ENTRY_OPPORTUNITIES_V2','volumeCue','zoneGap','EARLY_SIGNALS_V1','early-snapshot','earlyBoard','earlyFilter','PRICE_GUIDE_V2','pg-strip','pp-decision','pp-location','PRICE_PATTERNS_V1','pp-dialog','pp-chart','data-pattern')) {
            if (-not $response.Content.Contains($marker)) { throw "Missing live chart marker: $marker" }
        }
        foreach ($marker in @('top30TableWrap', 'fullTableWrap', 'positionDecisionSummary', 'quotePhaseBanner', 'LIVE_QUOTE_REFRESH_V1', 'refreshLiveQuotes', 'liveQuoteStatus', 'data-live-quote-price', 'data-live-pnl', 'data-live-trigger-gap', 'POSITION_LIVE_OBSERVATION_V1', 'data-live-observation', 'POSITION_ZONE_CHART_V1', 'data-position-zone-chart', 'position-zone-chart', 'etfIncomePlanner', 'etfi-data', 'etfi-capital', 'NEWS_PRICING_RADAR_V1', 'NEWS_BREAKOUT_RADAR_V1', 'newsPricingRadar', 'data-news-breakout-radar', $decisionTimingToken, 'financialCoverageBanner', 'horizon-score-strip', 'score-tabs', 'scoreTabPanel', 'cross-horizon-reading', 'long-coverage-note', 'table-sort-button', 'data-table-sort', 'dataCoverage', 'financialSourceMode', 'freshnessPenalty', 'todayAction', 'nextCheck', [string]$report.meta.etfDate)) {
            if (-not $response.Content.Contains($marker)) { throw "Live page is missing marker: $marker" }
        }
        if ($report.PSObject.Properties['internationalContext']) {
            foreach ($marker in @('INTERNATIONAL_CONTEXT_V1', 'quickGuide', 'checkPublishedUpdate', 'LIVE_QUOTE_REFRESH_V1', 'refreshLiveQuotes', 'liveQuoteStatus', 'POSITION_LIVE_OBSERVATION_V1', 'data-live-observation', 'POSITION_ZONE_CHART_V1', 'data-position-zone-chart', $decisionTimingToken)) {
                if (-not $response.Content.Contains($marker)) { throw "Live page is missing international marker: $marker" }
            }
        }
        $forbiddenLiveTerms = @(
            (-join @([char]0x5F85, [char]0x67E5, [char]0x6838, [char]0x5019, [char]0x9078)),
            (-join @([char]0x6CBB, [char]0x7406, [char]0x67E5, [char]0x6838)),
            (-join @([char]0x6CBB, [char]0x7406, [char]0x8B66, [char]0x793A))
        )
        foreach ($forbiddenLiveTerm in $forbiddenLiveTerms) {
            if ($response.Content.Contains($forbiddenLiveTerm)) {
                throw 'Live page still contains a forbidden governance decision marker.'
            }
        }
    }

    Write-Output 'HANDOFF_READY=true'
    Write-Output "NODE_VERSION=$nodeVersion"
    if (-not $SkipOpenCode) {
        Write-Output "OPENCODE_MODE=$openCodeMode"
        Write-Output "OPENCODE_VERSION=$openCodeVersion"
        if ($openCodeDesktop) { Write-Output "OPENCODE_DESKTOP=$openCodeDesktop" }
    }
    Write-Output "BRANCH=$branch"
    Write-Output "COMMIT=$head"
    if (-not $SkipLive) { Write-Output "PAGES_ACTIONS_COMMIT=$head" }
    Write-Output "ETF_DATE=$($report.meta.etfDate)"
    Write-Output "MARKET_DATE=$($report.meta.marketDate)"
    Write-Output "FOREIGN_HOLDING_HISTORY_DAYS=$($report.meta.foreignHoldingHistoryDays)"
    Write-Output "EVENTS_FETCHED_AT=$($events.fetchedAt)"
    Write-Output "NEWS_FEED_COVERAGE=$($events.sourceStatus.yahooNews.coverageRate)%"
    if (-not $SkipLive) { Write-Output "LIVE_URL=$LiveUrl" }
}
finally {
    Pop-Location
}
