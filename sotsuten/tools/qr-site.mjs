// 記念写真の右下に入れる、ほどふぉのサイトのQRを作る: node tools/qr-site.mjs
import QRCode from 'qrcode';
for (const out of ['public/crane/qr_site.png', '../kamepace/public/crane/qr_site.png', '../hodohodo_flutter/assets/crane/qr_site.png'])
  await QRCode.toFile(out, 'https://kame-pace-site.mofupowa.workers.dev/', { margin: 0, scale: 8, errorCorrectionLevel: 'M' });
