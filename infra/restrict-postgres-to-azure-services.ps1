<#
.SYNOPSIS
Restricts an Azure Database for PostgreSQL Flexible Server to Azure services.

.DESCRIPTION
Ensures a 0.0.0.0-0.0.0.0 Azure-services firewall rule exists, then removes
all other firewall rules. Azure's rule allows connections from any Azure
subscription, not only resources in this subscription.

.EXAMPLE
.\infra\restrict-postgres-to-azure-services.ps1 -WhatIf

.EXAMPLE
.\infra\restrict-postgres-to-azure-services.ps1
#>
[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'High')]
param(
    [string]$SubscriptionId,
    [string]$ResourceGroup = 'Ornio',
    [string]$ServerName = 'ornio-db',
    [string]$AzureRuleName = 'AllowAzureServices'
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command az -ErrorAction SilentlyContinue)) {
    throw 'Azure CLI is required. Install it and run az login first.'
}

$accountArguments = @('account', 'show', '--query', 'id', '--output', 'tsv')
if ($SubscriptionId) {
    $accountArguments += @('--subscription', $SubscriptionId)
}

$activeSubscription = & az @accountArguments
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($activeSubscription)) {
    throw 'Azure CLI is not authenticated. Run az login and select the target subscription.'
}

if ($SubscriptionId -and $activeSubscription -ne $SubscriptionId) {
    throw "Azure CLI selected subscription '$activeSubscription', not '$SubscriptionId'."
}

$listArguments = @(
    'postgres', 'flexible-server', 'firewall-rule', 'list',
    '--resource-group', $ResourceGroup,
    '--server-name', $ServerName,
    '--subscription', $activeSubscription,
    '--output', 'json'
)
$rulesJson = (& az @listArguments) -join [Environment]::NewLine
if ($LASTEXITCODE -ne 0) {
    throw "Could not list firewall rules for '$ServerName' in '$ResourceGroup'."
}

$rules = ConvertFrom-Json -InputObject $rulesJson -ErrorAction Stop
if ($null -eq $rules) {
    $rules = @()
} else {
    $rules = @($rules)
}
$azureRule = $rules |
    Where-Object {
        $_.startIpAddress -eq '0.0.0.0' -and
        $_.endIpAddress -eq '0.0.0.0'
    } |
    Select-Object -First 1

$ruleNameToKeep = if ($azureRule) { $azureRule.name } else { $AzureRuleName }
$nameCollision = $rules |
    Where-Object { $_.name -eq $ruleNameToKeep -and $_.name -ne $azureRule.name } |
    Select-Object -First 1

if ($nameCollision) {
    throw "Firewall rule '$ruleNameToKeep' already exists with a different IP range. Rename it before running this script."
}

$rulesToRemove = @($rules | Where-Object { $_.name -ne $ruleNameToKeep })
Write-Host "Target: $ServerName in resource group $ResourceGroup ($activeSubscription)"
Write-Host "The script will keep only the Azure-services 0.0.0.0-0.0.0.0 rule and remove $($rulesToRemove.Count) other firewall rule(s)."

if (-not $azureRule) {
    $createArguments = @(
        'postgres', 'flexible-server', 'firewall-rule', 'create',
        '--resource-group', $ResourceGroup,
        '--server-name', $ServerName,
        '--name', $AzureRuleName,
        '--start-ip-address', '0.0.0.0',
        '--end-ip-address', '0.0.0.0',
        '--subscription', $activeSubscription,
        '--output', 'none'
    )

    if ($PSCmdlet.ShouldProcess("$ServerName/$ResourceGroup", "Create Azure-services firewall rule '$AzureRuleName'")) {
        & az @createArguments
        if ($LASTEXITCODE -ne 0) {
            throw "Could not create the Azure-services firewall rule '$AzureRuleName'. No existing firewall rules were removed."
        }
    } elseif (-not $WhatIfPreference) {
        return
    }
}

foreach ($rule in $rulesToRemove) {
    $deleteArguments = @(
        'postgres', 'flexible-server', 'firewall-rule', 'delete',
        '--resource-group', $ResourceGroup,
        '--server-name', $ServerName,
        '--name', $rule.name,
        '--subscription', $activeSubscription,
        '--yes'
    )

    if ($PSCmdlet.ShouldProcess("$ServerName/$ResourceGroup", "Delete firewall rule '$($rule.name)'")) {
        & az @deleteArguments
        if ($LASTEXITCODE -ne 0) {
            throw "Could not delete firewall rule '$($rule.name)'."
        }
    }
}

if ($WhatIfPreference) {
    return
}

$verifyArguments = @(
    'postgres', 'flexible-server', 'firewall-rule', 'list',
    '--resource-group', $ResourceGroup,
    '--server-name', $ServerName,
    '--subscription', $activeSubscription,
    '--output', 'json'
)
$verifiedRulesJson = (& az @verifyArguments) -join [Environment]::NewLine
if ($LASTEXITCODE -ne 0) {
    throw "Could not verify firewall rules for '$ServerName'."
}

$verifiedRules = ConvertFrom-Json -InputObject $verifiedRulesJson -ErrorAction Stop
if ($null -eq $verifiedRules) {
    $verifiedRules = @()
} else {
    $verifiedRules = @($verifiedRules)
}
if (
    $verifiedRules.Count -ne 1 -or
    $verifiedRules[0].startIpAddress -ne '0.0.0.0' -or
    $verifiedRules[0].endIpAddress -ne '0.0.0.0'
) {
    throw 'Firewall verification failed: the server does not have exactly one Azure-services rule.'
}

Write-Host 'Verified: only the Azure-services firewall rule remains.'
