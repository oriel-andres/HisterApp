# Prueba técnica: Spotify Connect

Objetivo: confirmar que la app puede reproducir canciones en un parlante o TV
**sin mostrar el título**, con pausa y límite de 2 minutos.

## 1. Registrar la app en Spotify (una sola vez)

1. Entra a https://developer.spotify.com/dashboard con tu cuenta Premium.
2. **Create app**:
   - App name: `HisterApp` · Description: `Uso personal`
   - Redirect URI: `http://127.0.0.1:5173/` (con la barra final; Spotify
     no acepta `localhost`)
   - APIs: marca **Web API**
3. Abre la app creada → **Settings** → copia el **Client ID**.
   (No necesitas el Client Secret.)

## 2. Configurar y ejecutar

```bash
cd /Users/orielherrera/Proyectos/HisterApp
cp .env.example .env.local
```

Edita `.env.local` y pega tu Client ID. Luego:

```bash
npm run dev
```

Abre **http://127.0.0.1:5173/** en el computador.

## 3. Qué probar

- [x] Iniciar sesión con Spotify.
- [x] Abrir Spotify en el parlante o TV → **Buscar dispositivos** → aparece.
- [x] Pegar el link de una playlist **tuya** → Cargar.
- [x] **Primera canción** → suena en el parlante y la app no muestra datos.
- [x] Pausar / reanudar → el reloj se congela y continúa.
- [x] A los 2:00 la música se detiene sola.
- [x] **Revelar** → año, título, artista y portada.
- [ ] Revisar si el iPhone muestra el título en la pantalla de bloqueo o
      la Dynamic Island mientras suena en el parlante.

## Limitaciones conocidas de esta prueba

- Corre en el **computador** (no en el iPhone): Spotify exige HTTPS para
  cualquier redirect que no sea 127.0.0.1. Para probar desde el iPhone hay
  que publicar la app (ej. Netlify o Vercel) y agregar esa URL como Redirect
  URI. Será el paso siguiente.
- Las playlists editoriales de Spotify (las que crea Spotify) no se pueden
  leer desde apps nuevas; usa playlists creadas por ti.
- El año mostrado es el del álbum: puede ser de un remaster (por eso la app
  final permitirá corregirlo).
