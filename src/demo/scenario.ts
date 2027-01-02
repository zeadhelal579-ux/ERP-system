// Select a training dataset before the router redirects to the sign-in screen.
const selection =
  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('plant');
if (
  !import.meta.env.VITE_API_BASE_URL?.trim() &&
  (selection === 'large' || selection === 'small')
) {
  sessionStorage.setItem('plantScale', selection);
  sessionStorage.removeItem('sample-role');
}
export const largePlant =
  !import.meta.env.VITE_API_BASE_URL?.trim() &&
  typeof sessionStorage !== 'undefined' &&
  sessionStorage.getItem('plantScale') !== 'small';
