/**
 * @see https://umijs.org/docs/max/access#access
 * */
export default function access(
  _initialState: { currentUser?: API.CurrentUser } | undefined,
) {
  const hasAdminToken =
    typeof window !== 'undefined' && Boolean(window.localStorage.getItem('admin_token'));

  return {
    canAdmin: hasAdminToken,
  };
}
