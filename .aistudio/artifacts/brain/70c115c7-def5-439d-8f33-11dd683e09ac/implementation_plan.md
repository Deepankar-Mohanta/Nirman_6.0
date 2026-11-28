# Implementation Plan - Restore Mobile Number Field

## Proposed Changes

### Frontend
- **DashboardPage.tsx**:
  - Add back the "Official mobile number" input field to the organization premium request form between "Official Email Address" and "Organization Address".

### Backend
- **server.ts**:
  - Restore `mobileNumber.length < 7 ||` validation check and error message in `POST /api/premium/request`.

## Verification Plan
- Run `compile_applet` and `lint_applet` to ensure zero compilation or type errors.
- Restart dev server and verify the organization form.
