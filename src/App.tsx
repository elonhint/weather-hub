import { useState, useEffect } from "react";

interface StatItemProps {
  title: string;
  value: string;
  icon: string;
  getNeumorphismClass: () => string;
  primaryColor: string;
}

interface Weather {
  temp: number;
  code: number;
  time: string;
  humidity: number | null;
  wind: number | null;
  feelsLike: number;
  uv: number | null;
}

interface ForecastDay {
  date: string;
  temp_max: number;
  temp_min: number;
  sunrise: string;
  sunset: string;
  code: number;
}

interface HourlyForecast {
  time: string;
  temp: number;
  code: number;
}

function StatItem({ title, value, icon, getNeumorphismClass, primaryColor }: StatItemProps) {
  return (
    <div className={`p-3 rounded-xl ${primaryColor} ${getNeumorphismClass()}`}>
        <div className="text-xl mb-1">{icon}</div>
        <span className="font-semibold block text-gray-400 text-xs sm:text-sm">{title}</span>
        <span className="font-bold text-base sm:text-lg">{value}</span>
    </div>
  );
}

export default function App() {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [forecast, setForecast] = useState<ForecastDay[] | null>(null);
  const [hourly, setHourly] = useState<HourlyForecast[] | null>(null);
  const [city, setCity] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [unit, setUnit] = useState("C");
  const [darkMode, setDarkMode] = useState(false);
  const [timezone, setTimezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [searchLoadingIcon, setSearchLoadingIcon] = useState(0);

  const API_URL = "https://api.open-meteo.com/v1/forecast";

  const weatherIconMap: Record<number, { day: string; night: string }> = {
    0: { day: "☀️", night: "🌙" },
    1: { day: "🌤️", night: "☁️" },
    2: { day: "⛅", night: "☁️" },
    3: { day: "☁️", night: "☁️" },
    45: { day: "🌫️", night: "🌫️" }, 48: { day: "🌫️", night: "🌫️" },
    51: { day: "🌧️", night: "🌧️" }, 61: { day: "☔", night: "☔" },
    71: { day: "❄️", night: "❄️" },
    80: { day: "🌧️", night: "🌧️" },
    95: { day: "⚡", night: "⚡" }
  };

  const weatherAnimations = ["🌞", "⛅", "🌧️", "⛈️", "❄️", "🌫️"];
  const weatherCodeToText = (code: number) => ({
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy",
    3: "Overcast", 45: "Fog", 48: "Rime Fog",
    51: "Light Drizzle", 61: "Moderate Rain", 71: "Light Snowfall",
    80: "Rain Showers", 95: "Thunderstorm"
  }[code] || "Unknown");

  const getDisplayIcon = (code: number, isNight: boolean) => {
    const iconSet = weatherIconMap[code];
    if (!iconSet) return '🌍';

    if (code === 0 || code === 1) {
        return isNight ? iconSet.night : iconSet.day;
    }

    return iconSet.day;
  };

  const isTimeNight = () => {
    if (!weather || !forecast || forecast.length === 0) {
      return { isNight: false, displayIcon: '🌍' };
    }

    const currentDay = forecast[0];
    const now = new Date(weather.time);
    const sunrise = new Date(currentDay.sunrise);
    const sunset = new Date(currentDay.sunset);
    const isNightTime = now.getTime() < sunrise.getTime() || now.getTime() > sunset.getTime();
    const displayIcon = getDisplayIcon(weather.code, isNightTime);

    return { isNight: isNightTime, displayIcon };
  };

  const fetchAllWeather = async (lat: number, lon: number, detectedCity: string | null = null, detectedCountry: string | null = null) => {
    try {
      setLoading(true); setError("");
      const res = await fetch(`${API_URL}?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=temperature_2m,weathercode,apparent_temperature,relativehumidity_2m,windspeed_10m,uv_index&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,weathercode&timezone=auto`);
      const data = await res.json();
      if (!data || !data.current_weather || !data.hourly) throw new Error("Weather data unavailable");
      const current = data.current_weather;

      const firstHourly = data.hourly;

      setWeather({
        temp: current.temperature,
        code: current.weathercode,
        time: current.time,
        humidity: firstHourly.relativehumidity_2m ? firstHourly.relativehumidity_2m[0] : null,
        wind: firstHourly.windspeed_10m ? firstHourly.windspeed_10m[0] : null,
        feelsLike: firstHourly.apparent_temperature ? firstHourly.apparent_temperature[0] : current.temperature,
        uv: firstHourly.uv_index ? firstHourly.uv_index[0] : null
      });

      if (data.daily) {
        const dailyData = data.daily;
        const dailyForecast = dailyData.time.map((t: string, i: number) => ({
          date: t,
          temp_max: dailyData.temperature_2m_max[i],
          temp_min: dailyData.temperature_2m_min[i],
          sunrise: dailyData.sunrise[i],
          sunset: dailyData.sunset[i],
          code: dailyData.weathercode[i]
        }));
        setForecast(dailyForecast);
      }

      if (data.hourly) {
        const hourlyData = data.hourly;
        const hourlyForecast = hourlyData.time.slice(0, 24).map((t: string, i: number) => ({
          time: t,
          temp: hourlyData.temperature_2m[i],
          code: hourlyData.weathercode[i]
        }));
        setHourly(hourlyForecast);
      }

      if (detectedCity) setCity(detectedCity);
      if (detectedCountry) setCountryCode(detectedCountry);
      if (data.timezone) setTimezone(data.timezone);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load weather");
    } finally {
      setLoading(false);
    }
  };

  const fetchWeatherByCity = async () => {
    try {
      if (!query.trim()) throw new Error("Enter a city name");
      setLoading(true); setError("");
      setSearchLoadingIcon(0);

      const iconInterval = setInterval(() => {
        setSearchLoadingIcon(prev => (prev + 1) % weatherAnimations.length);
      }, 300);

      const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1`);
      const geo = await geoRes.json();
      if (!geo.results || geo.results.length === 0) throw new Error("City not found. Try a different spelling.");
      const { latitude, longitude, name, country_code } = geo.results[0];

      await fetchAllWeather(latitude, longitude, name, country_code);

      clearInterval(iconInterval);
      setSearchLoadingIcon(0);
    } catch (err) {
        setError(err instanceof Error ? err.message : "An error occurred");
        setLoading(false);
    }
  };

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        fetchAllWeather(latitude, longitude, "Current Location", null);
      },
      () => setError("Location access denied. Please search manually.")
    );
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const convertTemp = (temp: number) => unit === "C" ? temp.toFixed(1) : (temp * 9/5 + 32).toFixed(1);
  const toggleDarkMode = () => setDarkMode(!darkMode);

  const mainBgClass = darkMode ? 'bg-black' : 'bg-gray-50';
  const textClass = darkMode ? 'text-gray-100' : 'text-gray-800';
  const primaryColor = darkMode ? 'bg-gray-800/95' : 'bg-gray-100/95';
  const inputBgClass = 'bg-transparent';

  const getNeumorphismClass = (isPressed = false) => {
    if (darkMode) {
      return isPressed
        ? 'shadow-inner-dark'
        : 'shadow-neumorphism-dark';
    } else {
      return isPressed
        ? 'shadow-inner-light'
        : 'shadow-neumorphism-light';
    }
  };

  const formatDate = (date: Date) => date.toLocaleDateString('en-US', { timeZone: timezone, weekday: 'short', month: 'short', day: 'numeric' });
  const formatTime = (date: Date) => date.toLocaleTimeString('en-US', { timeZone: timezone, hour: '2-digit', minute: '2-digit' });

  const isInitialLoad = !weather && !loading && !error;
  const borderColorClass = darkMode ? 'border-gray-700' : 'border-gray-300';
  const { displayIcon } = isTimeNight();

  return (
    <div className={`w-full min-h-screen relative overflow-hidden font-sans ${mainBgClass}`}>

      <div className={`relative z-10 w-full min-h-screen flex flex-col items-center p-4 sm:p-8 transition-colors duration-500 ${textClass}`}>

        <div className={`absolute top-4 right-4 z-10 flex items-center gap-2 sm:gap-3`}>

          <div className={`flex shadow-md rounded-full border-2 ${borderColorClass} ${primaryColor.replace('/95', '')}`}>
              <button
                  onClick={() => setUnit('C')}
                  className={`px-3 py-1 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold transition-all rounded-l-full
                    ${unit === 'C' ? 'bg-blue-500 text-white' : `${darkMode ? 'text-gray-400' : 'text-gray-600'}`}`}>
                  °C
              </button>

              <button
                  onClick={() => setUnit('F')}
                  className={`px-3 py-1 sm:px-4 sm:py-2 text-xs sm:text-sm font-semibold transition-all rounded-r-full
                    ${unit === 'F' ? 'bg-blue-500 text-white' : `${darkMode ? 'text-gray-400' : 'text-gray-600'}`}`}>
                  °F
              </button>
          </div>

          <button
            onClick={toggleDarkMode}
            className={`p-1.5 sm:p-2 rounded-full transition-all shadow-md border-2 ${borderColorClass}
            ${primaryColor.replace('/95', '')} ${darkMode ? 'text-white' : 'text-gray-800'}`}>
              {darkMode ? '☀️' : '🌙'}
          </button>
        </div>

        <div className={`w-full max-w-4xl flex flex-col flex-grow`}>

          <div className={`flex flex-col w-full transition-all duration-700 ease-in-out ${isInitialLoad ? 'flex-grow justify-center' : 'justify-start mt-8'}`}>

              <h1 className="text-3xl sm:text-4xl font-extrabold mb-8 tracking-wider text-center">
                The Weather Hub
              </h1>

              <div className={`mb-8 w-full max-w-xl px-2 sm:px-0 mx-auto flex items-center
                               py-1 pl-4 pr-1 rounded-full ${primaryColor.replace('/95', '')} ${getNeumorphismClass()}`}>

                  <input
                      className={`flex-grow py-2 px-1 outline-none transition-all duration-300
                                  ${inputBgClass} ${textClass} placeholder-gray-500 border-none focus:ring-0`}
                      placeholder="Search city..."
                      value={query}
                      onChange={(e)=>setQuery(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') fetchWeatherByCity(); }}
                  />

                  <button
                      onClick={fetchWeatherByCity}
                      className={`w-10 h-10 sm:w-12 sm:h-12 flex-shrink-0 ml-1
                                  flex items-center justify-center text-white text-xl rounded-full
                                  bg-blue-500 hover:bg-blue-600 active:scale-[0.95] transition-all
                                  shadow-md`}
                      title="Search"
                  >
                      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                      </svg>
                  </button>
              </div>

              {error && <div className={`p-4 rounded-xl mb-6 w-full max-w-xl text-center ${darkMode ? 'bg-red-900/50' : 'bg-red-200'} shadow-lg text-red-400 mx-auto`}>{error}</div>}
              {loading && <div className={`p-6 rounded-xl w-full max-w-xl text-center ${primaryColor.replace('/95', '')} ${getNeumorphismClass()} flex items-center justify-center gap-3 font-semibold mx-auto`}><span className="text-3xl animate-spin-pulse">{weatherAnimations[searchLoadingIcon]}</span> Fetching Data...</div>}
          </div>

          {!loading && weather && (
            <div className="animate-fade-in">
              <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-6 px-2 sm:px-0">

                <div className={`p-6 sm:p-8 rounded-[40px] lg:col-span-2 flex flex-col items-center justify-between ${primaryColor} ${getNeumorphismClass()}`}>

                  <div className="w-full mb-6 text-center">
                    <div className="text-2xl sm:text-3xl font-bold flex items-center justify-center gap-3">
                      {countryCode && <img src={`https://flagcdn.com/32x24/${countryCode.toLowerCase()}.png`} alt={countryCode} className="w-8 h-6 rounded-md shadow-md" />}{city}
                    </div>
                    <div className="text-xs sm:text-sm text-gray-500 mt-1">{formatDate(currentTime)} | {formatTime(currentTime)}</div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 w-full">
                      <div className="text-[90px] sm:text-[120px] leading-none drop-shadow-lg animate-fade-in">
                          {displayIcon}
                      </div>
                      <div className="text-center sm:text-left">
                          <p className="text-6xl sm:text-7xl font-extrabold">{convertTemp(weather.temp)}°{unit}</p>
                          <p className="text-md sm:text-lg font-medium text-gray-400 mt-1">{weatherCodeToText(weather.code)}</p>
                      </div>
                  </div>

                  <div className="w-full grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-center text-sm mt-8">
                    <StatItem
                      title="Feels Like"
                      value={`${weather.feelsLike !== null ? convertTemp(weather.feelsLike) : 'N/A'}°${unit}`}
                      icon="🌡️"
                      getNeumorphismClass={getNeumorphismClass}
                      primaryColor={primaryColor.replace('/95', '')}
                    />
                    <StatItem
                      title="Humidity"
                      value={`${weather.humidity !== null ? weather.humidity : 'N/A'}%`}
                      icon="💧"
                      getNeumorphismClass={getNeumorphismClass}
                      primaryColor={primaryColor.replace('/95', '')}
                    />
                    <StatItem
                      title="Wind"
                      value={`${weather.wind !== null ? convertTemp(weather.wind) : 'N/A'} m/s`}
                      icon="💨"
                      getNeumorphismClass={getNeumorphismClass}
                      primaryColor={primaryColor.replace('/95', '')}
                    />
                    <StatItem
                      title="UV Index"
                      value={`${weather.uv !== null ? convertTemp(weather.uv) : 'N/A'}`}
                      icon="☀️"
                      getNeumorphismClass={getNeumorphismClass}
                      primaryColor={primaryColor.replace('/95', '')}
                    />
                  </div>
                </div>

                {forecast && (
                  <div className={`p-4 sm:p-6 rounded-[40px] lg:col-span-1 flex flex-col ${primaryColor} ${getNeumorphismClass()}`}>
                      <h3 className="text-xl font-bold mb-4 border-b border-gray-700/50 pb-2">7-Day Outlook</h3>
                      <div className="space-y-2">
                          {forecast.map((day, i) => (
                            <div key={i} className={`flex justify-between items-center p-3 rounded-xl transition-all ${primaryColor.replace('/95', '')} ${getNeumorphismClass()}`}>
                              <span className="font-semibold text-gray-400 text-sm w-1/4">{new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' })}</span>
                              <span className="text-xl sm:text-2xl w-1/4 text-center">{getDisplayIcon(day.code, false) || '🌍'}</span>
                              <span className="font-bold w-1/2 text-right text-sm sm:text-base">
                                  {convertTemp(day.temp_max)}° / <span className="text-gray-500 font-normal">{convertTemp(day.temp_min)}°</span>
                              </span>
                            </div>
                          ))}
                      </div>
                  </div>
                )}
              </div>

              {hourly && (
                <div className={`mt-12 sm:mt-16 w-full p-4 sm:p-6 rounded-[40px] ${primaryColor} ${getNeumorphismClass()} px-2 sm:px-0`}>
                  <h3 className="text-xl font-bold mb-4 border-b border-gray-700/50 pb-2 text-center">Next 24 Hours</h3>
                  <div className="w-full overflow-x-auto pb-2">
                    <div className="flex gap-3">
                      {hourly.map((hour, i) => {
                        let isHourlyNight = false;
                        if (forecast && forecast.length > 0) {
                            const hourlyTime = new Date(hour.time);
                            const sunrise = new Date(forecast[0].sunrise);
                            const sunset = new Date(forecast[0].sunset);
                            isHourlyNight = hourlyTime.getTime() < sunrise.getTime() || hourlyTime.getTime() > sunset.getTime();
                        }

                        return (
                          <div key={i} className={`p-3 min-w-[90px] rounded-xl flex flex-col items-center text-xs sm:text-sm transition-all ${primaryColor.replace('/95', '')} ${getNeumorphismClass()}`}>
                            <span className="font-semibold text-gray-400">{new Date(hour.time).toLocaleTimeString('en-US', { hour: '2-digit', hour12: true })}</span>
                            <span className="text-3xl my-2">
                                {getDisplayIcon(hour.code, isHourlyNight) || '🌍'}
                            </span>
                            <span className="font-bold text-lg">{convertTemp(hour.temp)}°</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="w-full mt-6 sm:mt-8 mb-4 text-right text-xs sm:text-sm text-gray-500 px-2 sm:px-0">
              Made by <a href="https://github.com/elonhint" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 transition-colors font-semibold">Elon Hint</a>
          </div>
        </div>
      </div>

      <style>{`
        .shadow-neumorphism-dark {
          box-shadow: 10px 10px 20px rgba(0, 0, 0, 0.9),
                      -10px -10px 20px rgba(45, 45, 45, 0.4);
        }
        .shadow-inner-dark {
          box-shadow: inset 5px 5px 10px #080808, inset -5px -5px 10px #242424;
        }

        .shadow-neumorphism-light {
          box-shadow: 10px 10px 20px rgba(160, 160, 160, 0.85),
                      -10px -10px 20px rgba(200, 200, 200, 0.75),
                      0 0 0 1px rgba(0, 0, 0, 0.08);
        }
        .shadow-inner-light {
          box-shadow: inset 4px 4px 8px #c5c5c5, inset -4px -4px 8px #ffffff;
        }

        @keyframes spinPulse {
            0%, 100% { transform: scale(1) rotate(0deg); opacity: 1; }
            50% { transform: scale(1.1) rotate(10deg); opacity: 0.8; }
        }
        .animate-spin-pulse {
            animation: spinPulse 1.5s infinite ease-in-out;
        }

        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(20px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
            animation: fadeIn 1s ease-out;
        }

      `}</style>
    </div>
  );
}
