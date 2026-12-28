package com.suzi.ledger;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Small credential vault: values are AES-GCM encrypted with a non-exportable Android Keystore key. */
public final class SecureStore {
    private static final String PREFS = "suzi_secure_cloud_v1";
    private static final String ALIAS = "suzi_cloud_credentials_v1";
    private SecureStore() {}
    private static synchronized SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).setRandomizedEncryptionRequired(true).build());
        return kg.generateKey();
    }
    public static synchronized boolean put(Context c, String name, String value) {
        try {
            if (value == null) { prefs(c).edit().remove(name).apply(); return true; }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = cipher.getIV(), enc = cipher.doFinal(value.getBytes("UTF-8")); byte[] out = new byte[iv.length + enc.length];
            System.arraycopy(iv, 0, out, 0, iv.length); System.arraycopy(enc, 0, out, iv.length, enc.length);
            prefs(c).edit().putString(name, Base64.encodeToString(out, Base64.NO_WRAP)).apply(); return true;
        } catch (Exception e) { return false; }
    }
    public static synchronized String get(Context c, String name) {
        try {
            String s = prefs(c).getString(name, null); if (s == null || s.isEmpty()) return "";
            byte[] all = Base64.decode(s, Base64.DEFAULT); if (all.length < 29) return "";
            byte[] iv = new byte[12]; System.arraycopy(all, 0, iv, 0, 12); Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv)); byte[] plain = cipher.doFinal(all, 12, all.length - 12); return new String(plain, "UTF-8");
        } catch (Exception e) { return ""; }
    }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
}
