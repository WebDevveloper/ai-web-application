// На Netlify браузер должен обращаться к /api своего сайта: иначе сессия
// зависит от поддержки сторонних cookie между netlify.app и onrender.com.
export function renderProxy(env) {
  const target = env.VITE_API_URL?.trim();
  return env.NETLIFY === "true" && /^https:\/\/[a-z0-9-]+\.onrender\.com\/?$/i.test(target)
    ? target : "";
}
