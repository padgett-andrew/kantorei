const {
  DEFAULT_ORPHAN_EXCLUSIONS,
  createDepcruiseConfig,
} = require('@apadgett/standards/depcruise');

const base = createDepcruiseConfig({
  layers: [
    {
      name: 'types-leaf-only',
      from: '^src/types/',
      cannotImport: ['^src/lib/', '^src/components/', '^src/pages/', '^src/layouts/'],
      comment: 'src/types/* must remain a leaf domain types layer with zero upward imports.',
    },
    {
      name: 'domain-pure',
      from: '^src/lib/domain/',
      cannotImport: ['^src/lib/providers/', '^src/components/', '^src/pages/', '^src/layouts/'],
      comment: 'src/lib/domain/* must stay pure and never import external providers or UI.',
    },
    {
      name: 'components-no-providers',
      from: '^src/components/',
      cannotImport: ['^src/lib/providers/', '^src/pages/'],
      comment: 'src/components/* must not import external providers directly; pass data via props.',
    },
  ],
  options: {
    exclude: {
      path: ['^node_modules/', '^dist/', '^\\.astro/', '^\\.wrangler/'],
    },
  },
});

// Refine built-in rules for Astro virtual modules (`astro:*`) and Astro-mounted React islands
// (knip natively parses .astro imports and enforces true orphan-file detection on src/components/).
const customForbidden = base.forbidden.map((rule) => {
  if (rule.name === 'not-to-unresolvable') {
    return {
      ...rule,
      to: { ...rule.to, pathNot: ['^astro:', '^cloudflare:'] },
    };
  }
  if (rule.name === 'no-orphans') {
    return {
      ...rule,
      from: {
        ...rule.from,
        pathNot: [
          ...DEFAULT_ORPHAN_EXCLUSIONS,
          '^src/components/',
          // Imported from .astro layout <script> tags (not parsed by depcruise; verified by knip)
          '^src/lib/client-telemetry\\.ts$',
        ],
      },
    };
  }
  return rule;
});

module.exports = {
  ...base,
  forbidden: customForbidden,
};
