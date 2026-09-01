Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Ruta dinámica
$scriptPath = Split-Path -Parent $MyInvocation.MyCommand.Definition
$imagePath = Join-Path $scriptPath "splash.png"

# Crear ventana
$form = New-Object Windows.Forms.Form
$form.FormBorderStyle = 'None'
$form.StartPosition = 'CenterScreen'
$form.Width = 900
$form.Height = 500
$form.BackColor = 'Black'
$form.TopMost = $true

# Imagen
$picture = New-Object Windows.Forms.PictureBox
$picture.Image = [System.Drawing.Image]::FromFile($imagePath)
$picture.SizeMode = 'StretchImage'
$picture.Dock = 'Fill'

$form.Controls.Add($picture)

# Mostrar splash
$form.Show()

# Esperar
Start-Sleep -Seconds 5

# Cerrar
$form.Close()