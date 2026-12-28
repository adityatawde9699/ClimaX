"""India's National AQI (CPCB, 2014) for particulate matter.

Concentrations are 24-hour averages in micrograms per cubic metre, as CPCB defines them.
"""

# (concentration upper bound, AQI upper bound). Each band starts where the previous one ends.
# CPCB leaves the Severe band open; its calculator scales it so that these bounds reach 500.
PM25_BREAKPOINTS = ((30, 50), (60, 100), (90, 200), (120, 300), (250, 400), (380, 500))
PM10_BREAKPOINTS = ((50, 50), (100, 100), (250, 200), (350, 300), (430, 400), (510, 500))


def _sub_index(concentration: float, breakpoints: tuple[tuple[float, float], ...]) -> float:
    if concentration < 0:
        raise ValueError("Concentration cannot be negative")
    low_concentration, low_index = 0.0, 0.0
    for high_concentration, high_index in breakpoints:
        if concentration <= high_concentration:
            share = (concentration - low_concentration) / (high_concentration - low_concentration)
            return low_index + share * (high_index - low_index)
        low_concentration, low_index = high_concentration, high_index
    return 500.0


def india_aqi(pm25: float | None = None, pm10: float | None = None) -> tuple[int, str] | None:
    """Return the AQI and its dominant pollutant, or None when neither reading is available."""
    indices = []
    if pm25 is not None:
        indices.append((round(_sub_index(pm25, PM25_BREAKPOINTS)), "PM2.5"))
    if pm10 is not None:
        indices.append((round(_sub_index(pm10, PM10_BREAKPOINTS)), "PM10"))
    return max(indices, key=lambda item: item[0]) if indices else None
