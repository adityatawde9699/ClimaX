'use client';

import { useCurrentUser } from '@/hooks/use-data';
import { formatDateTime } from '@/lib/format';

/** Marathi for the app shell, dashboard and incident screens, keyed by the English text. */
const marathi: Record<string, string> = {
  // Navigation
  'Live overview': 'थेट आढावा', Overview: 'आढावा', 'Risk map': 'जोखीम नकाशा', Hotspots: 'हॉटस्पॉट', Forecast: 'अंदाज', Alerts: 'इशारे', Reports: 'तक्रारी', 'Cross-border view': 'सीमापार दृश्य', Analytics: 'विश्लेषण', 'Data explorer': 'डेटा शोधक', Settings: 'सेटिंग्ज', 'AQI calendar': 'AQI दिनदर्शिका', 'Health impact': 'आरोग्यावर परिणाम', FAQ: 'नेहमीचे प्रश्न',
  'Search stations and incidents': 'केंद्रे आणि घटना शोधा', 'Demo data': 'नमुना डेटा', 'Sign out': 'साइन आउट',

  // Dashboard
  '{city} air quality': '{city} हवेची गुणवत्ता', 'Chhatrapati Sambhajinagar': 'छत्रपती संभाजीनगर',
  'Last reading {time}': 'शेवटची नोंद {time}', 'Loading readings…': 'नोंदी लोड होत आहेत…', 'Waiting for the first reading': 'पहिल्या नोंदीची प्रतीक्षा आहे',
  'Overall AQI': 'एकूण AQI', 'Active hotspots': 'सक्रिय हॉटस्पॉट', 'By risk score': 'जोखीम गुणांनुसार', 'High-risk incidents': 'उच्च जोखमीच्या घटना', 'Of {count} open': '{count} खुल्या घटनांपैकी',
  Wind: 'वारा', 'km/h': 'किमी/तास', 'km/h from {direction}': 'किमी/तास, {direction} दिशेकडून',
  N: 'उत्तर', NE: 'ईशान्य', E: 'पूर्व', SE: 'आग्नेय', S: 'दक्षिण', SW: 'नैऋत्य', W: 'पश्चिम', NW: 'वायव्य',
  'Citizen reports': 'नागरिकांच्या तक्रारी', 'All time': 'आतापर्यंत', 'All reports': 'सर्व तक्रारी', 'Loading reports…': 'तक्रारी लोड होत आहेत…', 'No reports yet': 'अद्याप तक्रार नाही',
  'Most severe alert': 'सर्वात गंभीर इशारा', 'All alerts': 'सर्व इशारे', 'All {count}': 'सर्व {count}', Sent: 'पाठवला', 'Not sent yet': 'अद्याप पाठवला नाही', 'Loading alerts…': 'इशारे लोड होत आहेत…', 'No active alerts': 'सक्रिय इशारे नाहीत', 'In app': 'ॲपमध्ये',
  'Health guidance': 'आरोग्य मार्गदर्शन', 'Advice by group': 'गटानुसार सल्ला', 'Mean AQI {aqi}, {band}. Stations: {count}': 'सरासरी AQI {aqi}, {band}. केंद्रे: {count}',
  'Waiting for sensor readings': 'नोंदींची प्रतीक्षा आहे',
  'Outdoor activity is suitable for most people': 'बहुतेक लोकांसाठी बाहेर वावरणे योग्य आहे',
  'Sensitive groups should watch prolonged outdoor activity': 'संवेदनशील व्यक्तींनी जास्त वेळ बाहेर राहताना काळजी घ्यावी',
  'Sensitive groups should reduce prolonged outdoor exertion': 'संवेदनशील व्यक्तींनी बाहेर जास्त वेळ श्रमाची कामे टाळावीत',
  'Limit time outdoors and follow active health advisories': 'बाहेर कमी वेळ थांबा आणि आरोग्य सूचनांचे पालन करा',
  'Open incidents': 'खुल्या घटना', 'Sort by': 'क्रम', Severity: 'तीव्रता', Status: 'स्थिती', Assignee: 'जबाबदार अधिकारी', 'Last updated': 'शेवटचा बदल', Send: 'पाठवा',
  'Field inspection': 'क्षेत्रीय पाहणी', 'Emissions control': 'उत्सर्जन नियंत्रण', 'Road watering': 'रस्त्यावर पाणी फवारणी', 'Public advisory': 'सार्वजनिक सूचना', 'Traffic diversion': 'वाहतूक वळवणे',
  Unassigned: 'नेमणूक नाही', 'Updated {time}': 'बदल {time}', Dispatch: 'पथक पाठवा', Details: 'तपशील', 'Loading incidents…': 'घटना लोड होत आहेत…', 'No open incidents need a crew': 'पथक आवश्यक असलेली खुली घटना नाही',
  'Recently resolved': 'नुकत्याच सुटलेल्या घटना', 'Resolved {time}': 'सुटली {time}',
  'Sources: air quality stations, Open-Meteo weather and forecasts, citizen reports': 'स्रोत: हवा गुणवत्ता केंद्रे, Open-Meteo हवामान व अंदाज, नागरिकांच्या तक्रारी', 'All feeds responding': 'सर्व स्रोत सुरू आहेत', 'Not loading: {names}': 'लोड होत नाही: {names}',
  readings: 'नोंदी', incidents: 'घटना', alerts: 'इशारे', reports: 'तक्रारी', hotspots: 'हॉटस्पॉट', weather: 'हवामान', totals: 'एकूण आकडे',

  // Map and forecast
  Stations: 'केंद्रे', Risk: 'जोखीम', Crews: 'पथके', 'My location': 'माझे स्थान', 'Stations reporting: {count} of {total}': 'नोंद देणारी केंद्रे: {total} पैकी {count}', 'No stations are connected yet': 'अद्याप केंद्र जोडलेले नाही',
  'Forecast for': 'अंदाज:', 'Likely range': 'संभाव्य मर्यादा', 'Nearby stations': 'जवळची केंद्रे', 'Stations, worst first': 'केंद्रे, सर्वात खराब आधी', 'No reading': 'नोंद नाही', Now: 'आता', 'In {hours} h': '{hours} तासांनी', '+{hours} h': '+{hours} तास', 'Loading forecast…': 'अंदाज लोड होत आहे…', 'No forecast has been made for this station yet': 'या केंद्रासाठी अद्याप अंदाज नाही', 'Station forecast': 'केंद्राचा अंदाज', 'Loading stations…': 'केंद्रे लोड होत आहेत…',

  // AQI bands and severity
  Good: 'चांगली', Satisfactory: 'समाधानकारक', Moderate: 'मध्यम', Poor: 'खराब', 'Very poor': 'अतिशय खराब', Severe: 'गंभीर',
  Low: 'कमी', High: 'उच्च', 'Very high': 'अति उच्च', Critical: 'अत्यंत गंभीर',

  // Statuses
  Open: 'खुली', Investigating: 'तपास सुरू', Dispatched: 'पथक पाठवले', Mitigated: 'नियंत्रणात', Resolved: 'सुटली', Dismissed: 'रद्द', Executed: 'कार्यवाही झाली', Completed: 'पूर्ण', Submitted: 'दाखल', 'Under review': 'तपासणीत', Verified: 'पडताळणी झाली',

  // Incident
  'Back to overview': 'आढाव्याकडे परत', 'This incident could not be loaded': 'ही घटना लोड होऊ शकली नाही', 'Mark as investigating': 'तपास सुरू करा', 'Mark as dispatched': 'पथक पाठवले अशी नोंद करा', 'Mark as mitigated': 'नियंत्रणात अशी नोंद करा', 'Mark as resolved': 'सुटली अशी नोंद करा',
  Progress: 'प्रगती', 'Opened {time}': 'नोंदवली {time}', 'Crew response': 'पथकाची कार्यवाही', 'Sent {time}': 'पाठवले {time}', 'Mark executed': 'कार्यवाही झाली', 'Mark completed': 'पूर्ण झाले', 'No crew has been sent yet': 'अद्याप पथक पाठवलेले नाही',
  'Risk score': 'जोखीम गुण', 'Not scored yet': 'अद्याप गुण नाहीत', '{score} of 100': '100 पैकी {score}', Location: 'स्थान', 'Assigned to': 'जबाबदार', 'Incident ID': 'घटना क्रमांक',
  'Air before and after': 'आधीची आणि नंतरची हवा', 'Before the crew': 'पथकापूर्वी', 'After the crew': 'पथकानंतर', Change: 'बदल',
  'Average PM2.5, µg/m³': 'सरासरी PM2.5, µg/m³', 'Readings: {count}': 'नोंदी: {count}', 'Loading measurement…': 'मोजमाप लोड होत आहे…',
  'Stations within 2 km. Before is the 6 hours up to dispatch, after is 6 to 24 hours later. Weather also affects these readings.': '2 किमीच्या आतील केंद्रे. आधी म्हणजे पथक पाठवण्यापूर्वीचे 6 तास, नंतर म्हणजे त्यानंतरचे 6 ते 24 तास. या नोंदींवर हवामानाचाही परिणाम होतो.',
  'Not enough station readings nearby to compare': 'तुलनेसाठी जवळच्या केंद्रांच्या पुरेशा नोंदी नाहीत',
  'Citizen report': 'नागरिकाची तक्रार', 'Emission: {level}': 'उत्सर्जन: {level}', 'With photo or video': 'फोटो किंवा व्हिडिओसह',
  'Waste incineration': 'कचरा जाळणे', 'Industrial emission': 'औद्योगिक उत्सर्जन', 'Construction dust': 'बांधकामाची धूळ', 'Road dust': 'रस्त्यावरील धूळ', 'Vehicular congestion': 'वाहतूक कोंडी', Other: 'इतर', 'Biomass burning': 'लाकूड व पालापाचोळा जाळणे', 'Fire incident': 'आग', Firecrackers: 'फटाके', 'Stone crusher dust': 'खडी क्रशरची धूळ', 'Brick kiln': 'वीटभट्टी', 'Generator smoke': 'जनरेटरचा धूर', 'Foul odour': 'दुर्गंधी', 'Hazardous chemical': 'घातक रसायन',
  'CIDCO N-6': 'सिडको एन-6', 'Station Road': 'स्टेशन रोड', 'Jalna Road': 'जालना रोड', Chikalthana: 'चिकलठाणा', Aurangpura: 'औरंगपुरा', 'Beed Bypass': 'बीड बायपास', Harsul: 'हर्सूल',
};

export const languages = [{ value: 'en', label: 'English', own: 'English' }, { value: 'hi', label: 'Hindi', own: 'Hindi' }, { value: 'mr', label: 'Marathi', own: 'मराठी' }] as const;

const marathiDate = new Intl.DateTimeFormat('mr-IN-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function useLabels() {
  const signedIn = typeof window !== 'undefined' && Boolean(window.localStorage.getItem('climax_access_token'));
  const language = useCurrentUser(signedIn).data?.preferred_language ?? 'en';
  const inMarathi = language === 'mr';
  /** Text with no translation, such as a title someone typed, is returned unchanged. */
  const t = (text: string, values: Record<string, string | number> = {}) => (
    ((inMarathi && marathi[text]) || text).replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match))
  );
  const date = (value: string) => inMarathi ? marathiDate.format(new Date(value)) : formatDateTime(value);
  return { language, t, date };
}
