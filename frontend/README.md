# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.
You can also try [the experimental native React Compiler support in plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md#rust-react-compiler) by using `compiler: true` in the plugin options instead of using the Babel plugin.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

### Oportunidades de stock

O gráfico compara os totais de pessoas com cada jogo na wishlist (laranja, `stats.wishing`) e de pessoas que já têm o jogo (cinzento, `stats.owned`). Execute `python3 scripts/export_games.py` na raiz para atualizar o catálogo a partir da base BGG.

Opcionalmente, `data/shop/AAAA-MM-DD.json` (data final) fornece dados locais por título, por exemplo `{"13":{"copies":2,"available":1,"requests":[0,0],"uses":[0,0]}}`. Os pares indicam totais observados em dois períodos consecutivos de 30 dias, do anterior para o atual. O aviso de possível excesso exige pelo menos um exemplar disponível e zero pedidos e utilizações em ambos os períodos. Cada entrada na prateleira local representa um exemplar quando não há contagem da loja.

As fichas resolvem a capa pela API de imagens do Geekdo através de `/bgg-cover/<id>` no servidor Vite. Em alojamento estático usam as miniaturas de `scripts/bgg_thumbnails.json`, associadas por ID do jogo a partir de [BGG Ranking Historicals](https://github.com/beefsack/bgg-ranking-historicals/blob/master/2024-01-01.csv) e [TidyTuesday](https://github.com/rfordatascience/tidytuesday/tree/master/data/2022/2022-01-25).
