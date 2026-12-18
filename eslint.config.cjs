module.exports = [
  {
    files: ['**/*.js', '**/*.cjs'],
    rules: {
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-unsafe-finally': 'error',
      'no-func-assign': 'error',
      'no-constant-binary-expression': 'error',
      'no-async-promise-executor': 'error',
      'no-self-assign': 'error',
      'no-cond-assign': 'error',
      'no-sparse-arrays': 'error',
      'no-fallthrough': 'error',
      'no-undef-init': 'error',
    },
  },
]
