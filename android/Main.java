package local.handhelp;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
public class Main extends Activity {
 private WebView web;
 public void onCreate(Bundle state){
  super.onCreate(state);
  web=new WebView(this);
  // Apply system insets to the parent. WebView does not reliably honour padding.
  android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
  frame.addView(web);
  setContentView(frame);
  frame.setOnApplyWindowInsetsListener((v,i)->{
    android.graphics.Insets space=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(space.left,space.top,space.right,space.bottom);return WindowInsets.CONSUMED;
  });
  web.getSettings().setJavaScriptEnabled(true);
  web.getSettings().setAllowFileAccess(false);
  web.getSettings().setAllowContentAccess(false);
  web.setWebChromeClient(new WebChromeClient());
  String home="http://127.0.0.1:4173/"+(getPackageName().endsWith(".customer")?"customer":"runner");
  web.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){
    android.net.Uri u=r.getUrl();
    if("https".equals(u.getScheme()) && u.getHost()!=null && u.getHost().endsWith(".supabase.co") && "/auth/v1/authorize".equals(u.getPath()) && r.hasGesture()){
     try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,u));}
     catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(Main.this,"Install a browser to sign in",android.widget.Toast.LENGTH_LONG).show();}
     return true;
    }
    return !home.equals(u.toString());}
  });
  web.loadUrl(home);
 }
 public void onDestroy(){web.destroy();super.onDestroy();}
}
