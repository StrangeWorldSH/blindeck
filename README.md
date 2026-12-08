# Blindeck

Plataforma académica y digital para estudiantes y profesores construida con React, TypeScript, Tailwind CSS y Firebase (Authentication + Firestore).

## Despliegue en GitHub Pages

1. Sube este repositorio a GitHub en la rama `main`.
2. En tu repositorio de GitHub ve a **Settings → Pages → Build and deployment → Source** y selecciona **GitHub Actions**.
3. El flujo `.github/workflows/deploy.yml` compilará y publicará automáticamente `dist/` en tu URL de GitHub Pages (`https://<tu-usuario>.github.io/<tu-repo>/`).

## Configuración en Firebase Console

1. **Correo electrónico / Contraseña**: En **Authentication → Sign-in method**, habilita el proveedor **Correo electrónico/Contraseña** para el registro y envío de correos de verificación.
2. **Dominio autorizado para GitHub Pages**: En **Authentication → Settings → Authorized domains**, agrega `<tu-usuario>.github.io` si también utilizarás el inicio de sesión con Google desde GitHub Pages.
