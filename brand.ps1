Add-Type -AssemblyName System.Drawing
$ErrorActionPreference='Stop'
$svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" fill="#061326" rx="25"/><g fill="none"><circle cx="53" cy="64" r="11" stroke="#42f7cd" stroke-width="9"/><circle cx="56" cy="64" r="25" stroke="#00def4" stroke-width="7"/><circle cx="60" cy="64" r="39" stroke="#0995ff" stroke-width="5"/><circle cx="64" cy="64" r="54" stroke="#768aff" stroke-width="3"/></g></svg>'
$svg | Set-Content Sada\icons\sada.svg
function New-BrandShape([int]$x,[int]$y,[int]$w,[int]$d){
 $p=[Drawing.Drawing2D.GraphicsPath]::new()
 $p.AddArc($x,$y,$d,$d,180,90);$p.AddArc(($x+$w-$d),$y,$d,$d,270,90);$p.AddArc(($x+$w-$d),($y+$w-$d),$d,$d,0,90);$p.AddArc($x,($y+$w-$d),$d,$d,90,90);$p.CloseFigure()
 return $p
}
foreach($n in 16,32,48,128,512,1024){
 $z=[Math]::Max(256,$n)
 $b=[Drawing.Bitmap]::new($z,$z);$g=[Drawing.Graphics]::FromImage($b);$g.SmoothingMode='AntiAlias';$g.PixelOffsetMode='Half';$g.ScaleTransform(($z/128),($z/128))
 $g.FillPath([Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#061326')),(New-BrandShape 0 0 128 50))
 $rings=@(@(53,11,9,'#42f7cd'),@(56,25,7,'#00def4'),@(60,39,5,'#0995ff'),@(64,54,3,'#768aff'))
 if($n -le 32){$rings=@(@(57,11,10,'#42f7cd'),@(59,26,8,'#00def4'),@(61,41,7,'#0995ff'),@(64,56,6,'#768aff'))}
 foreach($ring in $rings){
 $cx,$r,$w,$color=$ring
 $p=[Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml($color),$w)
 $g.DrawEllipse($p,($cx-$r),(64-$r),($r*2),($r*2))
 $p.Dispose()
 }
 $out=[Drawing.Bitmap]::new($n,$n);$gfx=[Drawing.Graphics]::FromImage($out);$gfx.InterpolationMode='HighQualityBicubic';$gfx.PixelOffsetMode='Half';$gfx.DrawImage($b,0,0,$n,$n)
 $out.Save("$pwd\Sada\icons\icon$n.png",[Drawing.Imaging.ImageFormat]::Png)
 $gfx.Dispose();$out.Dispose();$g.Dispose();$b.Dispose()
}

