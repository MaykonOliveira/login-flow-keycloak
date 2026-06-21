<!DOCTYPE html>
<html lang="${locale.currentLanguageTag}" class="${properties.kcHtmlClass!}">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex, nofollow"/>
  <title>${msg("loginTotpTitle")}</title>
  <link rel="icon" href="${url.resourcesPath}/img/logo.svg" type="image/svg+xml"/>
  <link rel="stylesheet" href="${url.resourcesPath}/css/trillia-login.css"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"/>
</head>
<body>
<div class="kc-page">

  <aside class="kc-brand">
    <div class="kc-brand__logo">
      <img src="${url.resourcesPath}/img/logo.svg" alt="Trillia B3"/>
    </div>
    <p class="kc-brand__tagline">
      Acesse sua conta para continuar na plataforma.
    </p>
    <div class="kc-brand__decoration"></div>
  </aside>

  <main class="kc-form-panel">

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

      <div class="kc-form-header">
        <h1>${msg("loginTotpTitle")}</h1>
        <p>${msg("loginTotpInstruction")}</p>
      </div>

      <#if message?has_content>
      <div class="kc-alert kc-alert--${message.type}">
        ${kcSanitize(message.summary)?no_esc}
      </div>
      </#if>

      <form id="kc-otp-login-form" action="${url.loginAction}" method="post">

        <#if otpLogin.userOtpCredentials?? && otpLogin.userOtpCredentials?size gt 1>
        <div class="kc-field">
          <label for="selectedCredentialId">${msg("loginTotpOneTime")}</label>
          <select id="selectedCredentialId" name="selectedCredentialId">
            <#list otpLogin.userOtpCredentials as credential>
            <option value="${credential.id}"
              <#if auth.selectedCredential?has_content && auth.selectedCredential == credential.id>selected</#if>>
              ${credential.userLabel!credential.id}
            </option>
            </#list>
          </select>
        </div>
        <#else>
        <input type="hidden" name="selectedCredentialId"
               value="<#if auth.selectedCredential?has_content>${auth.selectedCredential}</#if>"/>
        </#if>

        <div class="kc-field">
          <label for="otp">${msg("loginTotpOneTime")}</label>
          <input
            id="otp"
            name="otp"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="one-time-code"
            autofocus
            placeholder="000000"
          />
        </div>

        <button type="submit" class="kc-btn-primary">
          ${msg("doSubmit")}
        </button>

      </form>

    </div>

    <footer class="kc-form-footer">
      <a href="/auth/privacy-policy" class="kc-privacy">${msg("privacyPolicy")}</a>
    </footer>

  </main>
</div>
</body>
</html>
