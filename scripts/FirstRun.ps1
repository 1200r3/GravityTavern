$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms,System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$t = ConvertFrom-Json $env:GT_CHOICE
if ($env:GT_LOGIN -eq '1') {
    if ([Windows.Forms.MessageBox]::Show($t[13], 'GravityTavern', 'YesNo', 'Question') -eq 'Yes') {
        '{"action":"login"}'
    } else { '{"action":"read"}' }
    exit
}
$f = New-Object Windows.Forms.Form
$f.Text = 'GravityTavern'
$f.StartPosition = 'CenterScreen'
$f.FormBorderStyle = 'FixedDialog'
$f.MaximizeBox = $false
$f.AutoScaleMode = 'Dpi'
$f.Font = New-Object Drawing.Font('Segoe UI',10)
$f.ClientSize = New-Object Drawing.Size(580,394)
$f.BackColor = [Drawing.Color]::FromArgb(26,25,34)
$f.ForeColor = [Drawing.Color]::WhiteSmoke
function Add-Field($kind,$text,$x,$y,$w,$h) {
    $c = New-Object "Windows.Forms.$kind"
    $c.SetBounds($x,$y,$w,$h)
    $c.Text = $text
    if ($kind -eq 'Button') {
        $c.FlatStyle = 'Flat'
        $c.Cursor = 'Hand'
    }
    $f.Controls.Add($c)
    return $c
}
function Set-Primary($b) {
    $b.BackColor = [Drawing.Color]::FromArgb(236,185,107)
    $b.ForeColor = $f.BackColor
    $f.AcceptButton = $b
}
$brand = Add-Field Label 'GravityTavern' 24 15 524 25
$brand.ForeColor = [Drawing.Color]::FromArgb(236,185,107)
$heading = Add-Field Label $t[0] 24 44 530 36
$heading.Font = New-Object Drawing.Font('Segoe UI',14,[Drawing.FontStyle]::Bold)
$tip = Add-Field Label $t[1] 24 88 530 52
$install = Add-Field Button $t[2] 24 152 532 44
$api = Add-Field Button $t[3] 24 209 532 44
$read = Add-Field Button $t[4] 24 266 532 44
$addr = Add-Field TextBox '' 24 160 532 28
$model = Add-Field TextBox '' 24 226 250 28
$key = Add-Field TextBox '' 290 226 266 28
$key.UseSystemPasswordChar = $true
$back = Add-Field Button $t[10] 24 275 150 40
$go = Add-Field Button $t[9] 190 275 366 40
$fields = @($addr,$model,$key,$go,$back,
    (Add-Field Label ($t[6] + '   https://.../v1/chat/completions') 24 136 532 23),
    (Add-Field Label $t[7] 24 202 250 23),
    (Add-Field Label $t[8] 290 202 266 23))
$warn = Add-Field Label $env:GT_FAILURE 24 332 532 54
$warn.ForeColor = [Drawing.Color]::LightSalmon
function Show-Options([bool]$editing) {
    foreach ($c in $fields) { $c.Visible = $editing }
    foreach ($c in @($install,$api,$read)) { $c.Visible = !$editing }
    if ($editing) {
        $heading.Text=$t[3]; $tip.Text=$t[5]; Set-Primary $go; [void]$addr.Focus()
    } else {
        $heading.Text=$t[0]; $tip.Text=$t[1]; Set-Primary $install; [void]$install.Focus()
    }
}
$f.Tag = @{action='read'}
$install.Add_Click({ $f.Tag=@{action='install'}; $f.Close() })
$read.Add_Click({ $f.Close() })
$api.Add_Click({ Show-Options $true })
$back.Add_Click({ Show-Options $false })
$go.Add_Click({
    $uri=$null
    if (![Uri]::TryCreate($addr.Text.Trim(),[UriKind]::Absolute,[ref]$uri) -or
        ($uri.Scheme -ne 'https' -and !($uri.IsLoopback -and $uri.Scheme -eq 'http')) -or
        $uri.UserInfo -or $uri.Query -or $uri.Fragment -or !$model.Text.Trim() -or
        (!$uri.IsLoopback -and !$key.Text.Trim())) { $warn.Text=$t[11]; return }
    $f.Tag=@{action='api';url=$addr.Text;model=$model.Text;key=$key.Text}
    $f.Close()
})
Show-Options ($env:GT_FAILURE -eq $t[11])
[void]$f.ShowDialog()
$f.Tag | ConvertTo-Json -Compress
$f.Dispose()
