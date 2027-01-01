# DASTARKHWAN setup

## 1. Create Supabase project
Create a project at https://supabase.com. In Project Settings > API, copy the Project URL and anon/public key into `js/config.js`. Never use the `service_role` key in browser JavaScript.

## 2. Create database
Open SQL Editor in Supabase and run all of `supabase/schema.sql`.

## 3. Create first Principal
In Authentication > Users, add the Principal user with their email and password. Copy the user's UUID. Run this SQL after replacing the values:
```sql
insert into public.profiles(id,full_name,role)
values ('PASTE_AUTH_USER_UUID','Principal Name','principal');
```
Only this profile can create staff through the portal.

## 4. Deploy secure staff-creation function
Install Supabase CLI and link this project. From the project folder:
```bash
supabase functions deploy create-staff
```
Set function secrets (do not place service role key in frontend):
```bash
supabase secrets set SUPABASE_URL="YOUR_PROJECT_URL" SUPABASE_ANON_KEY="YOUR_ANON_KEY" SUPABASE_SERVICE_ROLE_KEY="YOUR_SERVICE_ROLE_KEY"
```
If your project uses JWT verification by default, keep it enabled. The function additionally checks that the signed-in user has the `principal` role.

## 5. Run locally
Because this uses JavaScript modules, do not open index.html by double-clicking. Use VS Code Live Server, or:
```bash
python -m http.server 5500
```
Then open http://localhost:5500

## Current workflow
- Donor submits a request. It is stored as `pending`.
- The database unique index prevents two active requests for the same date + meal, even if two donors submit at nearly the same time.
- Staff/Principal can approve or reject pending requests.
- Principal can pause public booking.
- Rejected/cancelled requests release the slot.

## Important production notes
- Configure Supabase Auth site URL and allowed redirect URLs for your deployed domain.
- Add email/phone verification or a manual contact verification process before treating a donor as confirmed.
- Back up your database. Test with dummy records first.
- The public form intentionally does not expose booking records. The unique index is the final duplicate protection; the availability check is only a convenience.


## Redesigned interface
The refreshed responsive UI is in `css/style.css` and the four HTML pages. Existing Supabase application scripts and `supabase/schema.sql` are retained. Open the folder in VS Code and run with Live Server or `python -m http.server 5500`.
