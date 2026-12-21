# Cómo poner la app en marcha

Son 4 pasos, todos gratis. Tardás unos 30 minutos.

## 1. Crear la base de datos (Supabase)

1. Entrá a https://supabase.com y creá una cuenta.
2. **New project**. Nombre: `elclub`. Región: **South America (São Paulo)** (la más cerca de Argentina).
   Guardá la contraseña de la base en un lugar seguro.
3. Cuando termine de crearse, andá a **SQL Editor → New query**, pegá todo el contenido de
   `supabase/migrations/20261221000000_base.sql` y tocá **Run**. Tiene que decir "Success".
   Después hacé lo mismo, en orden, con cada archivo nuevo de `supabase/migrations/` (por ejemplo `20261221010000_ajustes.sql`).
   **Cada vez que un cambio agrega un archivo ahí, hay que correrlo una vez** en el SQL Editor; si no, la app nueva falla.
4. Copiá estos dos datos:
   - **Project URL** (algo como `https://abcdefgh.supabase.co`). Está en **Project Settings → Data API**
     (en el menú de la izquierda, abajo de "Integrations"). También aparece si tocás el botón **Connect** arriba de todo.
     Si no la encontrás: es `https://` + el **Project ID** (Project Settings → General) + `.supabase.co`.
   - **Publishable key** (empieza con `sb_publishable_`). Está en **Project Settings → API Keys**, sección "Publishable key".
     **No uses la secret key** (`sb_secret_...`): esa da acceso total a la base y nunca va en la app.
     Tampoco hace falta la "legacy anon key": Supabase la retira a principios de 2027.

## 2. Configurar los emails de ingreso (¡importante!)

La app te deja entrar con un código que llega por email. **El email que trae Supabase de fábrica solo manda
2 emails por hora para todo el proyecto.** Con 10 amigos entrando el mismo día, la mayoría no va a poder entrar.

Solución para la beta: mandar los emails desde una cuenta de Gmail.

1. Creá un Gmail para la app (ej: `elclub.app@gmail.com`) y activale la verificación en 2 pasos.
2. En https://myaccount.google.com/apppasswords creá una "contraseña de aplicación". Copiala.
3. En Supabase: **Authentication → Emails → SMTP Settings → Enable custom SMTP**:
   - Sender email: tu Gmail · Sender name: `El club`
   - Host: `smtp.gmail.com` · Port: `465`
   - Username: tu Gmail · Password: la contraseña de aplicación
4. En **Authentication → Rate Limits**, subí "emails per hour" a 100.
5. En **Authentication → Emails → Templates** cambiá **dos** plantillas, porque Supabase usa una distinta
   según si la persona entra por primera vez o no:
   - **Confirm signup** (la primera vez que alguien entra). Asunto: `Tu código de El club`.
   - **Magic Link** (las veces siguientes). Mismo asunto.

   En las dos, reemplazá todo el contenido por:

   ```html
   <h2>Tu código para entrar a El club</h2>
   <p style="font-size:32px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
   <p>Escribilo en la app. Vence en 1 hora. Si no lo pediste, ignorá este email.</p>
   ```

   Si te olvidás de una, a esa gente le llega un link en inglés en vez del código. El link igual funciona
   (si tocan el link, entran), pero es confuso.

6. En **Authentication → URL Configuration → Site URL** poné la dirección de la web (la de Vercel, paso 4).
   Ahí es adonde lleva el link si alguien lo toca.

**Spam:** los emails que salen de un Gmail común suelen caer en spam la primera vez, sobre todo si están en inglés
o tienen solo un link. Con la plantilla en castellano y el código mejora, pero no se arregla del todo.
Pediles a tus amigos que, si lo encuentran en spam, toquen **“No es spam”**. La solución de verdad, para el
lanzamiento, es mandar desde un dominio propio (ej: `hola@elclub.app`) con un servicio como Resend: necesita comprar el dominio.

Gmail permite unos 500 emails por día: sobra para la beta. Para el lanzamiento conviene un servicio de emails
con dominio propio (por ejemplo Resend).

## 3. Probar en tu compu (opcional)

```
cp .env.example .env      # y completá los datos del paso 1
npm install
npm run web
```

## 4. Publicar la web (Vercel)

1. Entrá a https://vercel.com con tu cuenta de GitHub.
2. **Add New → Project** y elegí el repo `elclub`.
3. En **Environment Variables** cargá estas 3 variables con tus datos:
   `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `EXPO_PUBLIC_APP_URL`.
   - **Tipo: Config**, no Secret. Vercel no deja usar Secret en variables que empiezan con `EXPO_PUBLIC_`,
     porque esas quedan visibles en la página igual. No pasa nada: son datos públicos.
   - **Entornos: Production, Preview y Development** (marcá los tres).
   - Si ya la creaste como Secret, no se puede cambiar: borrala y creala de nuevo como Config.
   - `EXPO_PUBLIC_SUPABASE_URL` va **sola**, sin nada después de `.supabase.co` (ni `/rest/v1`, ni barra final).
   - En `EXPO_PUBLIC_APP_URL` poné la dirección que te da Vercel (podés corregirla después y volver a publicar).
   - **Si cambiás una variable, tenés que volver a publicar** (Deployments → los tres puntos del último → Redeploy).
     Los valores quedan guardados dentro de la web en el momento de publicarla.
4. **Deploy**. Cada vez que se aprueba un cambio en `main`, Vercel publica la versión nueva solo.

Después, en Supabase **Authentication → URL Configuration → Site URL**, poné esa misma dirección (paso 2.6).

## Pasar los datos del prototipo

1. En el prototipo (La Chiquileague) entrá como admin y tocá **Descargar respaldo de datos**.
2. En la app nueva, creá el club, andá a la pestaña **Club → Traer datos del prototipo** y subí el archivo.
3. Cada amigo entra, se une con el código y en **Club** elige cuál es su nombre en el plantel.

Hacé la importación **una sola vez**: si la repetís, los partidos se duplican.
