import styles from './GamePage.module.scss';

async function inlineSceneImage(image: SVGImageElement) {
  const href = image.getAttribute('href');
  if (!href || href.startsWith('data:')) return;

  const response = await fetch(href);
  if (!response.ok) throw new Error('Не удалось загрузить фон сцены');
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  image.setAttribute('href', dataUrl);
}

function copyScene(scene: SVGSVGElement) {
  const illustration = scene.cloneNode(true) as SVGSVGElement;
  const { width, height } = scene.getBoundingClientRect();
  illustration.classList.add(styles.game__screenshotScene);
  illustration.style.aspectRatio = `${width} / ${height}`;
  illustration.querySelectorAll('[data-person-id]').forEach((person) => {
    person.setAttribute('shape-rendering', 'crispEdges');
  });
  return illustration;
}

export async function saveDecisionScreenshot(content: HTMLDivElement, year: number, scene?: SVGSVGElement | null) {
  const screenshot = content.cloneNode(true) as HTMLDivElement;
  screenshot.querySelectorAll('[data-screenshot-ignore]').forEach((element) => element.remove());
  screenshot.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
  const illustration = scene && copyScene(scene);
  if (illustration) screenshot.prepend(illustration);
  screenshot.classList.add(styles.game__decisionSnapshot);
  screenshot.style.width = `${content.getBoundingClientRect().width}px`;
  screenshot.inert = true;
  document.body.appendChild(screenshot);

  try {
    if (illustration) {
      // The serialized SVG needs its background embedded for canvas rendering.
      await Promise.all([...illustration.querySelectorAll('image')].map(inlineSceneImage));
    }
    const { default: html2canvas } = await import('html2canvas');
    const canvas = await html2canvas(screenshot, {
      backgroundColor: null,
      scale: 2,
      logging: false,
      ignoreElements: (element) => element.parentElement === document.body && element !== screenshot,
      onclone: (_document, clone) => {
        clone.style.inset = '0 auto auto 0';
      },
    });
    const image = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Не удалось создать PNG'));
      }, 'image/png');
    });
    const url = URL.createObjectURL(image);
    const link = document.createElement('a');
    link.href = url;
    link.download = `событие-${year}.png`;
    link.hidden = true;
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  } finally {
    screenshot.remove();
  }
}
