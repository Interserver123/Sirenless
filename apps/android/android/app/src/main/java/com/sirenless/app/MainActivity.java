package com.sirenless.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.sirenless.app.guardian.GuardianPlugin;
import com.sirenless.app.guardian.GuardianService;
import com.sirenless.app.guardian.GuardianState;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GuardianPlugin.class);
        registerPlugin(VoicePlugin.class);
        super.onCreate(savedInstanceState);
        // keep Guardian running whenever the app is opened (it also starts on boot)
        if (GuardianState.configured(this)) GuardianService.start(this);
    }
}
