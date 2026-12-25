package com.biblestdy.signin;

import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.CreateCredentialResponse;
import androidx.credentials.CreatePublicKeyCredentialRequest;
import androidx.credentials.CreatePublicKeyCredentialResponse;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CredentialOption;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.GetPublicKeyCredentialOption;
import androidx.credentials.PublicKeyCredential;
import androidx.credentials.exceptions.CreateCredentialCancellationException;
import androidx.credentials.exceptions.CreateCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.credentials.exceptions.domerrors.InvalidStateError;
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import org.json.JSONException;

/**
 * Continue with Google and passkeys through Android's Credential Manager. Each
 * method hands the web code what the API checks (an ID token, a passkey
 * response) and keeps nothing. Sign in with Apple has no native form on
 * Android: "apple" is reported as not available.
 *
 * Failure codes are the same as in the iOS half (NativeSignInPlugin.swift).
 */
@CapacitorPlugin(name = "NativeSignIn")
public class NativeSignInPlugin extends Plugin {

    /** The Google WEB client id, which the ID token is made out to (the app's strings, from Gradle); empty in a build made without it. */
    private String googleClientId() {
        int id = getContext().getResources().getIdentifier("google_web_client_id", "string", getContext().getPackageName());
        return id == 0 ? "" : getContext().getString(id);
    }

    @PluginMethod
    public void availability(PluginCall call) {
        JSObject result = new JSObject();
        result.put("google", !googleClientId().isEmpty());
        result.put("apple", false);
        result.put("passkey", passkeys());
        call.resolve(result);
    }

    @PluginMethod
    public void google(PluginCall call) {
        String clientId = googleClientId();
        if (clientId.isEmpty()) {
            unavailable(call);
            return;
        }
        GetSignInWithGoogleOption.Builder option = new GetSignInWithGoogleOption.Builder(clientId);
        String nonce = call.getString("nonce");
        if (nonce != null) option.setNonce(nonce);
        get(call, option.build(), credential -> {
            if (
                !(credential instanceof CustomCredential) ||
                !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())
            ) return null;
            return new JSObject().put("idToken", GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken());
        });
    }

    @PluginMethod
    public void apple(PluginCall call) {
        unavailable(call);
    }

    @PluginMethod
    public void createPasskey(PluginCall call) {
        JSObject options = call.getObject("options");
        if (!passkeys()) {
            unavailable(call);
            return;
        }
        CreatePublicKeyCredentialRequest request;
        try {
            request = new CreatePublicKeyCredentialRequest(String.valueOf(options));
        } catch (RuntimeException e) {
            call.reject("Unreadable passkey options", "FAILED", e);
            return;
        }
        getActivity().runOnUiThread(() ->
            CredentialManager.create(getContext()).createCredentialAsync(
                getActivity(),
                request,
                null,
                ContextCompat.getMainExecutor(getContext()),
                new CredentialManagerCallback<CreateCredentialResponse, CreateCredentialException>() {
                    @Override
                    public void onResult(CreateCredentialResponse response) {
                        answer(call, () ->
                            new JSObject(((CreatePublicKeyCredentialResponse) response).getRegistrationResponseJson())
                        );
                    }

                    @Override
                    public void onError(@NonNull CreateCredentialException e) {
                        boolean exists =
                            e instanceof CreatePublicKeyCredentialDomException &&
                            ((CreatePublicKeyCredentialDomException) e).getDomError() instanceof InvalidStateError;
                        String code = e instanceof CreateCredentialCancellationException ? "CANCELED" : exists ? "EXISTS" : "FAILED";
                        call.reject(e.getType(), code, e);
                    }
                }
            )
        );
    }

    @PluginMethod
    public void getPasskey(PluginCall call) {
        if (!passkeys()) {
            unavailable(call);
            return;
        }
        GetPublicKeyCredentialOption option;
        try {
            option = new GetPublicKeyCredentialOption(String.valueOf(call.getObject("options")));
        } catch (RuntimeException e) {
            call.reject("Unreadable passkey options", "FAILED", e);
            return;
        }
        get(call, option, credential ->
            credential instanceof PublicKeyCredential
                ? new JSObject(((PublicKeyCredential) credential).getAuthenticationResponseJson())
                : null
        );
    }

    /** Credential Manager has passkeys from Android 9. */
    private boolean passkeys() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P;
    }

    private void unavailable(PluginCall call) {
        call.reject("Not available in this build or on this phone", "UNAVAILABLE");
    }

    private interface Read {
        JSObject from(Credential credential) throws JSONException;
    }

    private interface Make {
        JSObject get() throws JSONException;
    }

    private void get(PluginCall call, CredentialOption option, Read read) {
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
        getActivity().runOnUiThread(() ->
            CredentialManager.create(getContext()).getCredentialAsync(
                getActivity(),
                request,
                null,
                ContextCompat.getMainExecutor(getContext()),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        answer(call, () -> read.from(response.getCredential()));
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        String code = e instanceof GetCredentialCancellationException
                            ? "CANCELED"
                            : e instanceof NoCredentialException ? "NONE" : "FAILED";
                        call.reject(e.getType(), code, e);
                    }
                }
            )
        );
    }

    /** Resolve with what the credential holds; one that can't be read is a failure, never a crash. */
    private void answer(PluginCall call, Make make) {
        try {
            JSObject result = make.get();
            if (result == null) call.reject("Unexpected credential", "FAILED");
            else call.resolve(result);
        } catch (JSONException | RuntimeException e) {
            call.reject("Unreadable credential", "FAILED", e);
        }
    }
}
