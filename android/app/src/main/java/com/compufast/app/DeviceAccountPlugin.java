package com.compufast.app;

import android.accounts.AccountManager;
import android.app.Activity;
import android.content.Intent;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "DeviceAccount")
public class DeviceAccountPlugin extends Plugin {

  @PluginMethod
  public void pickGoogleAccount(PluginCall call) {
    try {
      Intent intent;
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        intent = AccountManager.newChooseAccountIntent(
          null,
          null,
          new String[] { "com.google" },
          null,
          null,
          null,
          null
        );
      } else {
        intent = AccountManager.newChooseAccountIntent(
          null,
          null,
          new String[] { "com.google" },
          false,
          null,
          null,
          null,
          null
        );
      }
      startActivityForResult(call, intent, "onAccountPicked");
    } catch (Exception e) {
      call.reject("No se pudo abrir el selector de cuentas del dispositivo.", e);
    }
  }

  @ActivityCallback
  private void onAccountPicked(PluginCall call, ActivityResult result) {
    if (call == null) {
      return;
    }
    if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
      String email = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
      if (email != null && !email.trim().isEmpty()) {
        JSObject ret = new JSObject();
        ret.put("email", email.trim());
        call.resolve(ret);
        return;
      }
    }
    call.reject("Selección cancelada.");
  }
}
