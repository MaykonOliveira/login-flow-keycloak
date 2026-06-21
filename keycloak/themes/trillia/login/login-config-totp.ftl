<!DOCTYPE html>
<html lang="${locale.currentLanguageTag}" class="${properties.kcHtmlClass!}">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex, nofollow"/>
  <title>${msg("loginTotpSetup")}</title>
  <link rel="icon" href="${url.resourcesPath}/img/logo.svg" type="image/svg+xml"/>
  <link rel="stylesheet" href="${url.resourcesPath}/css/trillia-login.css"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"/>
  <style>
    .kc-totp-steps { list-style: none; padding: 0; margin: 0 0 1.5rem; counter-reset: totp-step; }
    .kc-totp-steps li { counter-increment: totp-step; display: flex; gap: 0.75rem; margin-bottom: 0.75rem; font-size: 0.875rem; color: var(--gray-1); }
    .kc-totp-steps li::before { content: counter(totp-step); display: flex; align-items: center; justify-content: center; min-width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--blue); color: #fff; font-size: 0.75rem; font-weight: 600; }
    .kc-totp-qr { display: flex; justify-content: center; margin: 1rem 0; }
    .kc-totp-qr img { border: 1px solid var(--gray-4); border-radius: 8px; padding: 0.5rem; background: #fff; }
    .kc-totp-manual { background: var(--gray-5, #f5f5f5); border-radius: 6px; padding: 0.75rem 1rem; margin-bottom: 1rem; }
    .kc-totp-manual label { font-size: 0.75rem; font-weight: 600; color: var(--gray-2); display: block; margin-bottom: 0.25rem; }
    .kc-totp-manual code { font-family: monospace; font-size: 0.875rem; word-break: break-all; color: var(--gray-1); }
  </style>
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
        <h1>${msg("loginTotpSetup")}</h1>
      </div>

      <#if message?has_content>
      <div class="kc-alert kc-alert--${message.type}">
        ${kcSanitize(message.summary)?no_esc}
      </div>
      </#if>

      <ol class="kc-totp-steps">
        <li>${msg("loginTotpStep1")}</li>
        <li>${msg("loginTotpStep2")}</li>
        <li>${msg("loginTotpStep3")}</li>
      </ol>

      <div class="kc-totp-qr">
        <img src="data:image/png;base64,${totp.totpSecretQrCode}" alt="${msg("loginTotpScanBarcode")}"/>
      </div>

      <div class="kc-totp-manual">
        <label>${msg("loginTotpManualEntry")}</label>
        <code>${totp.totpSecretEncoded}</code>
      </div>

      <form id="kc-totp-settings-form" action="${url.loginAction}" method="post">

        <input type="hidden" name="totpSecret" value="${totp.totpSecret}"/>

        <div class="kc-field">
          <label for="totp">${msg("loginTotpOneTime")}</label>
          <input
            id="totp"
            name="totp"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="one-time-code"
            autofocus
            placeholder="000000"
          />
        </div>

        <div class="kc-field">
          <label for="userLabel">${msg("loginTotpDeviceName")}</label>
          <input
            id="userLabel"
            name="userLabel"
            type="text"
            autocomplete="off"
            placeholder="${msg("loginTotpAppName")}"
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
