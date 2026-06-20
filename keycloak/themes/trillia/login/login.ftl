<#import "template.ftl" as layout>
<!DOCTYPE html>
<html lang="${locale.currentLanguageTag}" class="${properties.kcHtmlClass!}">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex, nofollow"/>
  <title>${msg("loginAccountTitle")}</title>
  <link rel="icon" href="${url.resourcesPath}/img/logo.svg" type="image/svg+xml"/>
  <link rel="stylesheet" href="${url.resourcesPath}/css/trillia-login.css"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"/>
  <#if properties.styles?has_content>
    <#list properties.styles?split(' ') as style>
      <link href="${url.resourcesPath}/${style}" rel="stylesheet"/>
    </#list>
  </#if>
</head>
<body>
<div class="kc-page">

  <!-- ── Left brand panel ──────────────────────────────── -->
  <aside class="kc-brand">
    <div class="kc-brand__logo">
      <img src="${url.resourcesPath}/img/logo.svg" alt="Trillia B3"/>
    </div>
    <p class="kc-brand__tagline">
      Acesse sua conta para continuar na plataforma.
    </p>
    <div class="kc-brand__decoration"></div>
  </aside>

  <!-- ── Right form panel ──────────────────────────────── -->
  <main class="kc-form-panel">

    <!-- Language switcher -->
    <#if realm.internationalizationEnabled && locale.supported?size gt 1>
    <nav class="kc-locale">
      <#list locale.supported as l>
        <a href="${l.url}"
           class="<#if locale.currentLanguageTag == l.languageTag>active</#if>"
           title="${l.label}">${l.languageTag?upper_case?replace("_.*", "", "r")}</a>
      </#list>
    </nav>
    </#if>

    <div class="kc-form-wrap">

      <!-- Header -->
      <div class="kc-form-header">
        <h1>${msg("loginAccountTitle")}</h1>
        <p>${msg("loginTitle")}</p>
      </div>

      <!-- Alert message -->
      <#if message?has_content>
      <div class="kc-alert kc-alert--${message.type}">
        ${kcSanitize(message.summary)?no_esc}
      </div>
      </#if>

      <!-- Login form -->
      <form id="kc-form-login" action="${url.loginAction}" method="post">

        <div class="kc-field">
          <label for="username">${msg("username")}</label>
          <input
            id="username"
            name="username"
            type="email"
            autocomplete="email"
            autofocus
            placeholder="seuemail@empresa.com"
            value="${login.username!''}"
            <#if usernameEditDisabled??>disabled</#if>
          />
        </div>

        <div class="kc-field">
          <label for="password">${msg("password")}</label>
          <input
            id="password"
            name="password"
            type="password"
            autocomplete="current-password"
            placeholder="••••••••"
          />
        </div>

        <div class="kc-field-footer">
          <#if realm.rememberMe && !usernameEditDisabled??>
          <label class="kc-remember">
            <input type="checkbox" name="rememberMe" <#if login.rememberMe??>checked</#if>/>
            ${msg("rememberMe")}
          </label>
          <#else>
          <span></span>
          </#if>

          <#if realm.resetPasswordAllowed>
          <a href="${url.loginResetCredentialsUrl}" class="kc-forgot">${msg("doForgotPassword")}</a>
          </#if>
        </div>

        <input type="hidden" name="credentialId" value="<#if auth.selectedCredential?has_content>${auth.selectedCredential}</#if>"/>

        <button type="submit" class="kc-btn-primary">
          ${msg("doLogIn")}
        </button>

      </form>

      <!-- Social providers -->
      <#if social.providers??>
      <div class="kc-divider"><span>ou</span></div>
      <div class="kc-social">
        <#list social.providers as p>
        <a href="${p.loginUrl}" class="kc-btn-social">
          <#if p.alias == "google">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17.64 9.20455C17.64 8.56637 17.5827 7.95274 17.4764 7.36365H9V10.845H13.8436C13.635 11.9700 13.0009 12.9232 12.0477 13.5613V15.8195H14.9564C16.6582 14.2527 17.64 11.9455 17.64 9.20455Z" fill="#4285F4"/>
            <path d="M9 18C11.43 18 13.4673 17.1941 14.9564 15.8195L12.0477 13.5613C11.2418 14.1013 10.2109 14.4204 9 14.4204C6.65591 14.4204 4.67182 12.8372 3.96409 10.71H0.957275V13.0418C2.43818 15.9831 5.48182 18 9 18Z" fill="#34A853"/>
            <path d="M3.96409 10.71C3.78409 10.17 3.68182 9.59319 3.68182 9C3.68182 8.40682 3.78409 7.83 3.96409 7.29V4.95818H0.957275C0.347727 6.17318 0 7.54773 0 9C0 10.4523 0.347727 11.8268 0.957275 13.0418L3.96409 10.71Z" fill="#FBBC05"/>
            <path d="M9 3.57955C10.3214 3.57955 11.5077 4.03364 12.4405 4.92545L15.0218 2.34409C13.4632 0.891818 11.4259 0 9 0C5.48182 0 2.43818 2.01682 0.957275 4.95818L3.96409 7.29C4.67182 5.16273 6.65591 3.57955 9 3.57955Z" fill="#EA4335"/>
          </svg>
          </#if>
          ${msg("socialLoginWith", p.displayName)}
        </a>
        </#list>
      </div>
      </#if>

    </div><!-- /kc-form-wrap -->

    <!-- Footer -->
    <footer class="kc-form-footer">
      <a href="/auth/privacy-policy" class="kc-privacy">${msg("privacyPolicy")}</a>
    </footer>

  </main>
</div>
</body>
</html>
