# Blindeck

Plataforma académica y digital para estudiantes y profesores construida con React, TypeScript, Tailwind CSS y Firebase (Authentication + Firestore).

## Cómo publicar en GitHub Pages

1. Descarga o sube este proyecto a tu repositorio en GitHub en la rama `main`.
2. En GitHub abre **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
3. El flujo `.github/workflows/deploy.yml` instalará dependencias (`npm install`), compilará (`npm run build`) y publicará `dist/` automáticamente en `https://<tu-usuario>.github.io/<tu-repo>/`.

## Configuración en Firebase Console

1. En **Authentication → Sign-in method**, habilita el proveedor **Correo electrónico/Contraseña** para el registro y envío de correos de verificación.
2. En **Authentication → Settings → Authorized domains**, añade `<tu-usuario>.github.io` para que los enlaces de verificación funcionen desde tu sitio en GitHub Pages.
