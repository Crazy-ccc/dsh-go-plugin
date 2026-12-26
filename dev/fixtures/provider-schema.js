/**
 * Stand-in for @deepseek-ai/dsh-llm-pi-ai/provider in standalone smoke tests.
 * The plugin checks that the exported Config is a Schemastery schema before it
 * takes ownership of the provider route.
 */
export const Config = Object.assign(() => ({}), {
  '~standard': { vendor: 'schemastery', version: 1 },
  toJSON: () => ({ type: 'object', dict: {} }),
})
