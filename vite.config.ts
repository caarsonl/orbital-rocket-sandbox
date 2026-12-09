import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';

function inlineAssetsPlugin(): Plugin {
  return {
    name: 'inline-assets',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset') return;

      let html = String(htmlAsset.source);
      let inlinedJs = '';

      for (const [fileName, chunk] of Object.entries(bundle)) {
        if (chunk.type === 'asset' && fileName.endsWith('.css')) {
          const cssTag = new RegExp(
            `<link[^>]*href=["']\\.?/?${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`,
            'g'
          );
          html = html.replace(cssTag, `<style>\n${String(chunk.source)}\n</style>`);
          delete bundle[fileName];
        } else if (chunk.type === 'chunk' && chunk.isEntry) {
          const scriptTag = new RegExp(
            `<script[^>]*src=["']\\.?/?${fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*><\\/script>`,
            'g'
          );
          html = html.replace(scriptTag, '');
          inlinedJs = chunk.code;
          delete bundle[fileName];
        }
      }

      // Also ensure style.css is inlined in <head> if Vite didn't emit a separate CSS asset
      const cssPath = path.resolve(process.cwd(), 'style.css');
      if (!html.includes('<style>') && fs.existsSync(cssPath)) {
        const rawCss = fs.readFileSync(cssPath, 'utf-8');
        html = html.replace('</head>', `<style>\n${rawCss}\n</style>\n</head>`);
      }

      if (inlinedJs) {
        html = html.replace('</body>', `<script>\n${inlinedJs}\n</script>\n</body>`);
      }

      html = html.replace(/ crossorigin/g, '');
      htmlAsset.source = html;
    }
  };
}

export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        format: 'iife',
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name][extname]'
      }
    }
  },
  plugins: [inlineAssetsPlugin()]
});
