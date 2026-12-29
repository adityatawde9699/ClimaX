# Three-minute demo

One pollution incident, from a citizen's report to cleaner air. For municipal
corporations and government pollution authorities.

**The incident, its readings and its before-and-after result are sample data.
Say so at the start.** The schools and hospitals are real places. Wind and
current forecasts are live, from Open-Meteo.

## Before you start

1. Reset the demo within the hour before you present, so the readings are
   current: run `DB_TIMEOUT_SECONDS=30 PYTHONPATH=apps/api python scripts/seed-demo.py`
   with the demo database's URLs. It takes about a minute on a hosted database;
   let it finish. Vercel does not do this for you. Render does it at every
   start, which includes waking from sleep on the free plan.
2. Open the API's `/health` a few minutes early to wake it.
3. Open `/login` and choose **Authority**. You should land on the dashboard,
   with "All feeds responding" at the bottom right.
4. To present in Hindi or Marathi, use the language list at the top of any page,
   including sign-in. The choice stays on this device. Titles, descriptions and
   reports stay in the language they were written in, and place names are found
   best when typed in English.

## Walkthrough

### 0:00 Dashboard

Point to the overall AQI, the cases under **Needs action**, then the map and its
seven stations.

> "This is the environment cell's view of Chhatrapati Sambhajinagar. The
> incident I'll show uses sample data. The question ClimaX answers is not only
> how bad the air is, but what we did about it and whether it worked."

### 0:25 The warning

Point to **Most severe alert**, "PM2.5 forecast to rise near CIDCO N-6".

> "The forecast showed PM2.5 rising near CIDCO N-6, so nearby schools could be
> warned before it peaked."

### 0:40 The citizen report

Click **All reports**, and point to the last report in the list, about
burning waste near a school.

> "Four hours later a resident reported smoke from burning waste near a school."

### 0:55 The incident

Click **Live overview**. Under **Recently resolved**, click **Automatic very
high risk incident**. Point to **Progress**, then **Risk score** and **Citizen
report**.

> "ClimaX combines the air reading with the schools and hospitals within one
> kilometre. A report triggers that check, and when the score is very high it
> opens an incident by itself. An officer investigated, sent a field team, and closed it once the air was better."

### 1:25 The proof

Point to **Air before and after**.

> "Average PM2.5 within two kilometres was 123 before the team went out, and 53
> after: 57 percent lower. The number of readings is shown, and so is the
> caution that weather plays a part too."

### 1:50 Do it live

1. Sign out with the button at the bottom of the menu, and choose **Citizen**.
   Type the address `Sant Meera School, N-3 CIDCO` and the pincode `431003`,
   choose the type and the emission level, describe the smoke, and click
   **Send report**. The message says the report is now part of an open case.
2. Sign out and choose **Authority**. The new case is first under **Needs
   action**, as **Automatic very high risk incident**. Click its name. The
   report and a map of the place are on the page.
3. Click **Mark as investigating**.
4. Click **Send a crew**, choose the type of crew, then click **Send crew**.
5. Click **Mark executed**, then **Mark completed**.
6. Click **Mark as mitigated**, then **Mark as resolved**.

> "Nobody typed in a priority. The report triggered the check, and the air
> reading and the schools and hospitals nearby made it very high."
>
> "Each step is recorded with who was sent and when. This one can't show a
> before-and-after result yet: we wait at least six hours for new readings
> instead of claiming success straight away."

Only citizens can send reports; officers see the list and act on it. If you have
time, sign in as **Citizen** again: **My reports** shows how far each report has
got, and the air result once its case is resolved.

### 2:45 Close

> "From report to response to result, in one place, that you can show the public
> and the pollution control board."

## Likely questions

- **Is this real data?** The incident and station readings are samples, and the
  station codes on the **Stations** page start with `SAMPLE-`. The AQI calendar
  is built from the same kind of samples. Wind and current forecasts are live.
- **Why does the forecast fall so sharply after "Now"?** "Now" is a sample reading
  and the later hours are the live forecast, so the two do not join up. With
  real stations both would describe the same air.
- **What if the address is not on the map?** The form says so and asks for a
  landmark, a pincode or the phone's location. With only a pincode or suburb the
  report is saved for an officer, and no incident opens from a rough location.
- **Does every report open an incident?** No. The report only triggers the check;
  it does not raise the score. In cleaner air, or far from schools and
  hospitals, it waits in the list for an officer.
- **Does the drop prove the team caused it?** No. It shows that nearby air
  improved after the action. Weather and other sources also change readings.
- **How is the risk score made?** 40% air quality, 35% schools and hospitals
  within 1 km, and 25% population density. Density is one fixed value for now.
