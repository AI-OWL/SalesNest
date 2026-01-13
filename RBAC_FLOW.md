# RBAC Implementation - Complete Code Flow

## End-to-End Flow: User Login to Role-Based Access

### Step 1: User Signs In

**Frontend:** `frontend/src/store/authStore.ts`
```typescript
signIn(email, password)
  → Calls Supabase auth.signInWithPassword()
  → Receives session with user data
  → Calls fetchProfile() to get role
```

**Backend:** `backend/app/features/auth/routes.py`
```python
POST /api/auth/signin
  → Validates credentials
  → Fetches/creates Profile with role
  → Returns AuthResponse with role included
```

**Response:**
```json
{
  "access_token": "jwt-token",
  "user": {
    "id": "user-uuid",
    "email": "user@example.com",
    "role": "user"  // or "admin"
  }
}
```

### Step 2: Frontend Stores Role

**Frontend:** `frontend/src/store/authStore.ts`
```typescript
fetchProfile()
  → Queries profiles table
  → Extracts role from profile
  → Updates auth store: { role: 'user' | 'admin' | 'manager' }
```

**Auth Store State:**
```typescript
{
  user: User,
  session: Session,
  profile: { role: 'user', ... },
  role: 'user',  // Extracted for easy access
  ...
}
```

### Step 3: User Navigates to Protected Page

**Example: User tries to access `/audit` (Admin only)**

**Frontend:** `frontend/src/app/audit/page.tsx`
```tsx
<ProtectedRoute>           // Step 3a: Check authentication
  <RoleProtectedRoute      // Step 3b: Check role
    allowedRoles={UserRole.ADMIN}
  >
    <AuditLogsPage />
  </RoleProtectedRoute>
</ProtectedRoute>
```

**Flow:**
1. `ProtectedRoute` checks: `user && session` exist
2. If not authenticated → redirect to `/auth/login`
3. If authenticated → `RoleProtectedRoute` checks role
4. If `role !== 'admin'` → show "Access Denied" or redirect
5. If `role === 'admin'` → render page

### Step 4: Page Makes API Call

**Frontend:** `frontend/src/app/audit/page.tsx`
```typescript
fetchLogs()
  → authFetch('/api/audit/logs')
  → Includes JWT token in Authorization header
```

**Backend:** `backend/app/features/audit/routes.py`
```python
@router.get("/logs")
async def get_audit_logs(
    user_role: UserRole = Depends(require_admin),  // Role check
    current_user = Depends(get_current_user),      // Auth check
):
    # Only executes if user_role === UserRole.ADMIN
    return audit_logs
```

**Backend Flow:**
1. `get_current_user` → Validates JWT token
2. `require_admin` → Calls `get_user_role(user)`
3. `get_user_role` → Queries Profile table for role
4. If `role !== 'admin'` → Raises HTTPException(403)
5. If `role === 'admin'` → Returns data

### Step 5: Navigation Filtering

**Frontend:** `frontend/src/components/layout/Navbar.tsx`
```typescript
const { role } = useAuthStore()

// Filter nav items based on role
const visibleNavItems = navItems.filter((item) => {
  return item.roles.includes(role)
})

// Render only visible items
visibleNavItems.map(item => <NavLink />)
```

**Result:**
- Admin sees: Home, Training, Leads, Achievements, History, Integrations, **Audit Logs**
- User sees: Home, Training, Leads, Achievements, History, Integrations
- Audit Logs link hidden from non-admins

## Detailed Component Interactions

### Backend: Role Check Dependency Chain

```
API Request
  ↓
get_current_user() dependency
  ↓ Validates JWT token
  ↓ Returns user object
  ↓
require_admin() dependency
  ↓ Calls get_user_role(user)
  ↓ Queries Profile.role from database
  ↓ Validates role === 'admin'
  ↓ Returns UserRole.ADMIN
  ↓
Route handler executes
```

### Frontend: Role Check Component Chain

```
Page Load
  ↓
ProtectedRoute component
  ↓ Checks: user && session
  ↓ If not → redirect to /auth/login
  ↓ If yes → continue
  ↓
RoleProtectedRoute component
  ↓ Checks: role in allowedRoles
  ↓ If not → show "Access Denied"
  ↓ If yes → render children
  ↓
Page content renders
```

## Security Layers

### Layer 1: Authentication (Who are you?)
- JWT token validation
- Session management
- Token refresh

### Layer 2: Authorization (What can you do?)
- Role checking
- Permission validation
- Resource ownership

### Layer 3: UI/UX (What do you see?)
- Navigation filtering
- Component rendering
- Route protection

## Example: Complete Request Flow

**Scenario:** Admin user accesses audit logs

```
1. User clicks "Audit Logs" in navbar
   → Navbar checks: role === 'admin' → Link visible
   
2. User navigates to /audit
   → ProtectedRoute: user authenticated? ✅
   → RoleProtectedRoute: role === 'admin'? ✅
   → Page renders
   
3. Page component mounts
   → useEffect triggers fetchLogs()
   → authFetch('/api/audit/logs')
   → Request includes: Authorization: Bearer <token>
   
4. Backend receives request
   → get_current_user validates token ✅
   → require_admin checks role ✅
   → Query database for logs
   → Return logs data
   
5. Frontend receives response
   → Update state with logs
   → Render log entries
```

**Scenario:** Regular user tries to access audit logs

```
1. User navigates to /audit (direct URL)
   → ProtectedRoute: user authenticated? ✅
   → RoleProtectedRoute: role === 'admin'? ❌ (role === 'user')
   → Show "Access Denied" page
   → OR redirect to home
   
2. User tries API call directly
   → GET /api/audit/logs
   → get_current_user validates token ✅
   → require_admin checks role ❌
   → HTTPException(403, "Access denied")
   → Frontend receives 403 error
```

## Database Queries

### Role Lookup Query
```sql
SELECT role FROM profiles WHERE id = :user_id;
```

### Profile Creation (Signup)
```sql
INSERT INTO profiles (id, email, full_name, role)
VALUES (:user_id, :email, :full_name, 'user');
```

### Role Update (Admin only, future feature)
```sql
UPDATE profiles SET role = :new_role WHERE id = :user_id;
```

## Error Handling

### Backend Errors
- **401 Unauthorized**: Invalid/missing token
- **403 Forbidden**: Valid token but insufficient role
- **404 Not Found**: Resource doesn't exist or user doesn't have access

### Frontend Errors
- **Access Denied Page**: Shown when role check fails
- **Redirect to Login**: When authentication fails
- **Error Messages**: Displayed for API errors

## Performance Considerations

1. **Role Caching**: Role is fetched on each request (could be cached in JWT claims for performance)
2. **Database Queries**: Profile lookup is optimized with indexed `id` column
3. **Frontend State**: Role stored in Zustand store (client-side only, not in JWT)

## Testing Scenarios

### Test Case 1: Admin Access
```
Given: User with role='admin'
When: Accesses /audit
Then: Page renders successfully
And: API returns audit logs
```

### Test Case 2: User Access Denied
```
Given: User with role='user'
When: Accesses /audit
Then: "Access Denied" page shown
And: API returns 403 Forbidden
```

### Test Case 3: Unauthenticated Access
```
Given: No user session
When: Accesses /audit
Then: Redirected to /auth/login
```

### Test Case 4: Navigation Filtering
```
Given: User with role='user'
When: Views navbar
Then: "Audit Logs" link is hidden
And: Other links are visible
```

## Summary

✅ **Complete RBAC Flow Implemented:**
- Authentication → Authorization → UI Filtering
- Backend role guards → Frontend route protection
- Database role storage → API role validation
- Navigation filtering → Component rendering

The system provides multiple layers of security and a seamless user experience based on roles.
