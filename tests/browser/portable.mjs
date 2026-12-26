// Optional engines for the day shift and the keyboard/touch desk.
// Use the normal Chromium + SwiftShader suites for the first-person room.
import { chromium, firefox, webkit } from 'playwright';

export const engine = process.env.SZ_BROWSER || 'chromium';

export function launchBrowser(withoutWebGL = false) {
  switch (engine) {
    case 'firefox':
      return firefox.launch({ firefoxUserPrefs: { 'webgl.disabled': withoutWebGL } });
    case 'webkit':
      return webkit.launch();
    case 'chromium':
      return chromium.launch({ executablePath:process.env.CHROMIUM_PATH || undefined,
        args:withoutWebGL ? ['--disable-webgl'] :
          ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
    default:
      throw Error('SZ_BROWSER must be chromium, firefox or webkit');
  }
}

// Exercise the built-in fallback even with a renderer available.
export function noRenderer(page) {
  return page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args);
    };
  });
}
