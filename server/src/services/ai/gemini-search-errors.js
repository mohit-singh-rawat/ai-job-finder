export function groundedSearchFailureMessage(error, model) {
  const status = Number(error?.status || error?.code);
  if (status === 404) {
    return `Google reports that the grounded-search model ${model} is unavailable. Set GEMINI_SEARCH_MODEL to a model available to your API project. No paid model was selected.`;
  }
  if ([400, 403].includes(status)) {
    return `Google denied grounded search for ${model}. Check that the model and Google Search tool are enabled for your API project. No paid model was selected; check the server log for Google's exact error.`;
  }
  if (status === 429) {
    return 'Google Gemini Search quota or rate limit was reached. Wait for the quota to reset; no paid model was selected.';
  }
  if (/no verifiable source links/i.test(error?.message || '')) {
    return 'Google Search returned no verifiable job-listing citations. Try again from Jobs later.';
  }
  if (/no JSON job results|validation|invalid_type/i.test(error?.message || '')) {
    return 'Gemini Search returned an unexpected response. Check the server log for details, then retry from Jobs.';
  }
  return `Gemini grounded job search failed (${error?.name || 'unknown error'}). Check the server log for details.`;
}
