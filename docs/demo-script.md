# Three-minute demo

One pollution incident, from a citizen's report to cleaner air. For municipal
corporations and government pollution authorities.

**The incident, its readings and its before-and-after result are sample data.
Say so at the start.** The schools and hospitals are real places. Wind and
current forecasts are live, from Open-Meteo.

## Before you start

1. Reset the demo within the hour before you present, so the readings are
   current: run `PYTHONPATH=apps/api python scripts/seed-demo.py` with the demo
   database's URLs. Vercel does not do this for you. Render does it at every
   start, which includes waking from sleep on the free plan.
2. Open the API's `/health` a few minutes early to wake it.
3. Open `/login` and choose **Authority**. You should land on the dashboard,
   with "All feeds responding" at the bottom right.
4. To present in Marathi, choose it under **Settings** and save. Titles,
   descriptions and reports stay in the language they were written in.

## Walkthrough

### 0:00 Dashboard

Point to the overall AQI, the map and the two stations.

> "This is the environment cell's view of Chhatrapati Sambhajinagar. The
> incident I'll show uses sample data. The question ClimaX answers is not only
> how bad the air is, but what we did about it and whether it worked."

### 0:25 The warning

Point to **Most severe alert**, "PM2.5 forecast to rise near CIDCO N-6".

> "The forecast showed PM2.5 rising near CIDCO N-6, so nearby schools could be
> warned before it peaked."

### 0:40 The citizen report

Click **All reports**, and point to the smoke report under **Recent reports**.

> "Four hours later a resident reported smoke from burning waste near a school."

### 0:55 The incident

Click **Live overview**. Under **Recently resolved**, click **Automatic very
high risk incident**. Point to **Progress**, then **Risk score** and **Citizen
report**.

> "ClimaX combines the air reading with the schools and hospitals within one
> kilometre. When that score is very high, it opens an incident by itself. An
> officer investigated, sent a field team, and closed it once the air was better."

### 1:25 The proof

Point to **Air before and after**.

> "Average PM2.5 within two kilometres was 123 before the team went out, and 53
> after: 57 percent lower. The number of readings is shown, and so is the
> caution that weather plays a part too."

### 1:50 Do it live

1. Click **Overview**. Under **Open incidents**, click **Construction dust near
   Station Road**.
2. Click **Mark as investigating**.
3. Click **Overview**. Next to **Send**, choose **Road watering**, then click
   **Dispatch**.
4. Open the incident again. Click **Mark executed**, then **Mark completed**.
5. Click **Mark as mitigated**, then **Mark as resolved**.

> "Each step is recorded with who was sent and when. This one can't show a
> before-and-after result yet: we wait at least six hours for new readings
> instead of claiming success straight away."

Do not use **Mark as dispatched** on the incident page. It changes the status
without sending a crew, so there is nothing to measure.

### 2:45 Close

> "From report to response to result, in one place, that you can show the public
> and the pollution control board."

## Likely questions

- **Is this real data?** The incident and station readings are samples, and the
  station codes start with `SAMPLE-`. Wind and current forecasts are live.
- **Does the drop prove the team caused it?** No. It shows that nearby air
  improved after the action. Weather and other sources also change readings.
- **How is the risk score made?** 40% air quality, 35% schools and hospitals
  within 1 km, and 25% population density. Density is one fixed value for now.
