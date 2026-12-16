package com.erick.ilhbermuda.parte1;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;

/**
 * Ilha Bermuda — app Android nativo.
 * WebView em tela cheia landscape servindo o jogo dos assets por uma origem
 * local https (necessário para módulos JS e localStorage funcionarem).
 *
 * Compatibilidade: minSdk 26 (Android 8). Toda API mais nova que isso
 * (ex.: WindowInsetsController, Android 11/API 30) fica atrás de guarda
 * Build.VERSION.SDK_INT com fallback — sem a guarda, o app fechava ao
 * abrir em Android 8/9/10 com NoSuchMethodError.
 */
public class MainActivity extends Activity {

    private static final String ORIGIN = "https://ilha.local";
    private WebView webView;
    private boolean rendererRecoveries;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        requestHighRefreshRate();
        hideSystemBars();
        try {
            createWebView();
        } catch (Throwable t) {
            // Sem provedor de WebView funcional: mostra erro amigável em vez
            // de fechar o app sem explicação.
            showNativeError();
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView() {
        WebView view = new WebView(this);
        view.setBackgroundColor(0xFF0B131B);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        // v53: assets locais nunca vêm do cache velho (senão, ao atualizar
        // o APK, o index antigo pede um JS que não existe mais e não abre)
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        // Online WebRTC (data channel) a partir da origem local https.
        // setMixedContentMode existe desde a API 21 — seguro no minSdk 26.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // v53: o microfone ainda é só visual e o data channel do
                // online não precisa de câmera/microfone — nega tudo em
                // vez de conceder todos os recursos pedidos.
                request.deny();
            }
        });
        view.setWebViewClient(new LocalAssetClient());
        webView = view;
        setContentView(view);
        view.loadUrl(ORIGIN + "/index.html");
    }

    private void showNativeError() {
        webView = null;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(0xFF0B131B);
        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        root.setPadding(pad, pad, pad, pad);

        TextView title = new TextView(this);
        title.setText("Ops! O jogo não conseguiu abrir 😢");
        title.setTextColor(Color.WHITE);
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        TextView body = new TextView(this);
        body.setText("O navegador interno do aparelho (WebView) não respondeu. "
                + "Atualize o \"Android System WebView\" e o Chrome na Play Store, "
                + "reinicie o celular e tente de novo. Seu progresso não foi apagado.");
        body.setTextColor(0xFFCBD5E1);
        body.setTextSize(15);
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, pad / 2, 0, pad);
        root.addView(body);

        Button retry = new Button(this);
        retry.setText("Tentar de novo");
        retry.setOnClickListener(v -> {
            try {
                createWebView();
            } catch (Throwable t) {
                showNativeError();
            }
        });
        root.addView(retry);
        setContentView(root);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        // evaluateJavascript existe desde a API 19.
        // Fecha modal / volta ao lobby dentro do jogo, sem sair do app sem querer.
        webView.evaluateJavascript(
                "window.dispatchEvent(new Event('android-back'))", null);
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
        hideSystemBars();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) {
                parent.removeView(webView);
            }
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    /**
     * Pede a maior taxa de atualização da tela (120Hz no Ace 2 Pro).
     * preferredRefreshRate/preferredDisplayModeId: API 23+, dentro do
     * minSdk 26, mas tudo em try/catch — se o aparelho/WebView limitar a
     * 60Hz, o jogo detecta no JS e mostra o máximo real no contador.
     */
    private void requestHighRefreshRate() {
        try {
            WindowManager.LayoutParams attrs = getWindow().getAttributes();
            attrs.preferredRefreshRate = 120f;
            Display display = getWindowManager().getDefaultDisplay();
            if (display != null) {
                Display.Mode current = display.getMode();
                Display.Mode best = current;
                for (Display.Mode mode : display.getSupportedModes()) {
                    if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                            && mode.getPhysicalHeight() == current.getPhysicalHeight()
                            && mode.getRefreshRate() > best.getRefreshRate()) {
                        best = mode;
                    }
                }
                attrs.preferredDisplayModeId = best.getModeId();
            }
            getWindow().setAttributes(attrs);
        } catch (Throwable ignored) {
            // sem suporte: segue na taxa padrão do aparelho
        }
    }

    private void hideSystemBars() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                // Android 11+ (API 30): WindowInsetsController.
                WindowInsetsController controller = getWindow().getInsetsController();
                if (controller != null) {
                    controller.hide(WindowInsets.Type.statusBars()
                            | WindowInsets.Type.navigationBars());
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    return;
                }
            }
        } catch (Throwable ignored) {
            // Qualquer falha aqui cai para o modo imersivo antigo abaixo.
        }
        // Android 8/9/10 (API 26-29): modo imersivo clássico.
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    /** Serve os arquivos do jogo (assets/public) na origem local https://ilha.local */
    private class LocalAssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            // shouldInterceptRequest(WebResourceRequest) existe desde a API 21.
            String url = request.getUrl().toString();
            if (!url.startsWith(ORIGIN)) {
                return null;
            }
            String path = request.getUrl().getPath();
            if (path == null || path.equals("/")) {
                path = "/index.html";
            }
            try {
                InputStream stream = getAssets().open("public" + path);
                WebResourceResponse response =
                        new WebResourceResponse(mimeType(path), "UTF-8", stream);
                java.util.Map<String, String> headers = new java.util.HashMap<>();
                headers.put("Cache-Control", "no-store");
                response.setResponseHeaders(headers);
                return response;
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // onRenderProcessGone/RenderProcessGoneDetail: API 26 (= minSdk).
            // O processo de renderização morreu (memória, GPU, WebView
            // atualizando): recria a WebView e recarrega o jogo uma vez;
            // se morrer de novo, mostra a tela de erro amigável.
            if (view != webView) {
                return true;
            }
            ViewGroup parent = (ViewGroup) view.getParent();
            if (parent != null) {
                parent.removeView(view);
            }
            view.destroy();
            webView = null;
            if (!rendererRecoveries) {
                rendererRecoveries = true;
                try {
                    createWebView();
                    // v53: se ficar estável, libera uma nova recuperação
                    // futura (antes era uma vez na vida do app)
                    new android.os.Handler(android.os.Looper.getMainLooper())
                            .postDelayed(() -> rendererRecoveries = false, 60000);
                    return true;
                } catch (Throwable t) {
                    // cai para a tela de erro abaixo
                }
            }
            showNativeError();
            return true;
        }

        private String mimeType(String path) {
            if (path.endsWith(".html")) return "text/html";
            if (path.endsWith(".js")) return "text/javascript";
            if (path.endsWith(".css")) return "text/css";
            if (path.endsWith(".png")) return "image/png";
            if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
            if (path.endsWith(".svg")) return "image/svg+xml";
            if (path.endsWith(".json")) return "application/json";
            if (path.endsWith(".woff2")) return "font/woff2";
            if (path.endsWith(".glb")) return "model/gltf-binary";
            return "application/octet-stream";
        }
    }
}
