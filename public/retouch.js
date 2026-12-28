function clamp(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function sample(data, width, height, x, y) {
  const i = (Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))) * 4;
  return [data[i], data[i + 1], data[i + 2]];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function borderTone(data, width, height) {
  const points = [];
  const stepX = Math.max(1, Math.floor(width / 24));
  const stepY = Math.max(1, Math.floor(height / 24));
  for (let x = 0; x < width; x += stepX) {
    points.push(sample(data, width, height, x, 0), sample(data, width, height, x, height - 1));
  }
  for (let y = 0; y < height; y += stepY) {
    points.push(sample(data, width, height, 0, y), sample(data, width, height, width - 1, y));
  }
  const mean = points.reduce((sum, color) => [sum[0] + color[0], sum[1] + color[1], sum[2] + color[2]], [0, 0, 0])
    .map(value => value / points.length);
  const spread = points.reduce((sum, color) => sum + distance(color, mean), 0) / points.length;
  return { mean, spread, uniform: spread < 28 };
}

export async function retouchPhoto(file, { background = '#f7f4ee' } = {}) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0, width, height);
    const frame = context.getImageData(0, 0, width, height);
    const { data } = frame;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 16) {
      r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
    }
    const avg = [(r / count) || 1, (g / count) || 1, (b / count) || 1];
    const gray = (avg[0] + avg[1] + avg[2]) / 3;
    const gain = avg.map(value => gray / value);
    const tone = borderTone(data, width, height);
    const paper = background.match(/[a-f0-9]{2}/gi).map(hex => parseInt(hex, 16));
    for (let i = 0; i < data.length; i += 4) {
      let red = data[i] * gain[0];
      let green = data[i + 1] * gain[1];
      let blue = data[i + 2] * gain[2];
      red = (red - 128) * 1.06 + 132;
      green = (green - 128) * 1.06 + 132;
      blue = (blue - 128) * 1.06 + 132;
      if (tone.uniform && distance([red, green, blue], tone.mean) < 34) {
        red = paper[0]; green = paper[1]; blue = paper[2];
      }
      data[i] = clamp(red);
      data[i + 1] = clamp(green);
      data[i + 2] = clamp(blue);
    }
    context.putImageData(frame, 0, 0);
    const portrait = document.createElement('canvas');
    const targetW = 1200;
    const targetH = 1500;
    portrait.width = targetW;
    portrait.height = targetH;
    const out = portrait.getContext('2d', { alpha: false });
    out.fillStyle = background;
    out.fillRect(0, 0, targetW, targetH);
    const fit = Math.min((targetW - 72) / width, (targetH - 72) / height);
    const drawW = Math.round(width * fit);
    const drawH = Math.round(height * fit);
    out.drawImage(canvas, Math.round((targetW - drawW) / 2), Math.round((targetH - drawH) / 2), drawW, drawH);
    const blob = await new Promise(resolve => portrait.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) throw new Error('Não foi possível preparar a fotografia.');
    return blob;
  } finally {
    image.close();
  }
}
