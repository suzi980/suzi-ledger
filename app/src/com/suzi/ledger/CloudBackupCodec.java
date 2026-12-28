package com.suzi.ledger;

import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** End-to-end backup encryption. PBKDF2-HMAC-SHA256 + AES-256-GCM; key never leaves the phone. */
public final class CloudBackupCodec {
    private static final byte[] MAGIC = "SZLDBK1".getBytes(StandardCharsets.US_ASCII);
    private static final int ITER = 120000, SALT = 16, IV = 12, TAG_BITS = 128;
    private CloudBackupCodec() {}
    private static SecretKeySpec derive(String pass, byte[] salt) throws Exception {
        PBEKeySpec spec = new PBEKeySpec(pass.toCharArray(), salt, ITER, 256);
        try { byte[] k = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded(); return new SecretKeySpec(k, "AES"); }
        finally { spec.clearPassword(); }
    }
    public static String encrypt(String plain, String pass) throws Exception {
        if (pass == null || pass.length() < 8) throw new IllegalArgumentException("备份密码至少8位");
        SecureRandom r = new SecureRandom(); byte[] salt = new byte[SALT], iv = new byte[IV]; r.nextBytes(salt); r.nextBytes(iv);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.ENCRYPT_MODE, derive(pass, salt), new GCMParameterSpec(TAG_BITS, iv));
        byte[] enc = c.doFinal(plain.getBytes(StandardCharsets.UTF_8)); byte[] out = new byte[MAGIC.length + SALT + IV + enc.length];
        int p = 0; System.arraycopy(MAGIC, 0, out, p, MAGIC.length); p += MAGIC.length; System.arraycopy(salt, 0, out, p, SALT); p += SALT; System.arraycopy(iv, 0, out, p, IV); p += IV; System.arraycopy(enc, 0, out, p, enc.length);
        return Base64.encodeToString(out, Base64.NO_WRAP);
    }
    public static String decrypt(String b64, String pass) throws Exception {
        byte[] all = Base64.decode(b64, Base64.DEFAULT); int need = MAGIC.length + SALT + IV + 16;
        if (all.length < need || !Arrays.equals(Arrays.copyOfRange(all, 0, MAGIC.length), MAGIC)) throw new IllegalArgumentException("不是苏子记账云端备份");
        int p = MAGIC.length; byte[] salt = Arrays.copyOfRange(all, p, p + SALT); p += SALT; byte[] iv = Arrays.copyOfRange(all, p, p + IV); p += IV;
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding"); c.init(Cipher.DECRYPT_MODE, derive(pass, salt), new GCMParameterSpec(TAG_BITS, iv));
        return new String(c.doFinal(all, p, all.length - p), StandardCharsets.UTF_8);
    }
}
