package com.sgpcledger.app.repository;

import android.content.Context;
import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.reflect.TypeToken;
import com.sgpcledger.app.models.BiometricPunch;
import com.sgpcledger.app.models.BudgetHead;

import java.io.InputStream;
import java.io.InputStreamReader;
import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.List;

public class LocalDataRepository {
    private static LocalDataRepository instance;
    private Context context;
    private Gson gson;

    private LocalDataRepository(Context context) {
        this.context = context.getApplicationContext();
        this.gson = new Gson();
    }

    public static synchronized LocalDataRepository getInstance(Context context) {
        if (instance == null) {
            instance = new LocalDataRepository(context);
        }
        return instance;
    }

    public List<BiometricPunch> getLocalBiometricPunches() {
        try {
            InputStream is = context.getAssets().open("public/local_biometric_db.json");
            InputStreamReader reader = new InputStreamReader(is);
            JsonObject jsonObject = gson.fromJson(reader, JsonObject.class);
            reader.close();

            if (jsonObject != null && jsonObject.has("punches")) {
                Type listType = new TypeToken<List<BiometricPunch>>(){}.getType();
                return gson.fromJson(jsonObject.get("punches"), listType);
            }
        } catch (Exception e) {
            e.printStackTrace();
        }
        return new ArrayList<>();
    }

    public List<BudgetHead> getSgpcStandard46BudgetHeads() {
        List<BudgetHead> heads = new ArrayList<>();
        heads.add(new BudgetHead("SGPC-SCH-01", "ਤਨਖਾਹ ਟੀਚਿੰਗ ਸਟਾਫ (ਅਨਕਵਰਡ)", "Teaching Staff Salaries", 4550000.0, "Educational Tier", true));
        heads.add(new BudgetHead("SGPC-SCH-02", "ਤਨਖਾਹ ਨਾਨ ਟੀਚਿੰਗ ਸਟਾਫ", "Non-Teaching Staff Salaries", 1850000.0, "Educational Tier", true));
        heads.add(new BudgetHead("SGPC-SCH-03", "ਪ੍ਰਾਇਵੇਟ ਬੱਸਾਂ ਦਾ ਖਰਚਾ / ਠੇਕਾ", "School Bus Subcontracts", 3500000.0, "Transport Tier", true));
        heads.add(new BudgetHead("SGPC-BUD-01", "ਗੁਰੂ ਕਾ ਲੰਗਰ ਰਸਦ ਅਤੇ ਦੁੱਧ", "Guru Ka Langar Provisions", 2500000.0, "Gurdwara Tier", false));
        heads.add(new BudgetHead("SGPC-BUD-02", "ਇਮਾਰਤ ਮਰੰਮਤ ਅਤੇ ਕਾਰ ਸੇਵਾ", "Building Maintenance & Kar Seva", 5000000.0, "Infrastructure", true));
        heads.add(new BudgetHead("SGPC-BUD-03", "ਧਰਮ ਪ੍ਰਚਾਰ ਅਤੇ ਪ੍ਰਕਾਸ਼ਨ", "Dharam Prachar & Publications", 1200000.0, "Religious Tier", false));
        heads.add(new BudgetHead("SGPC-BUD-04", "ਬਿਜਲੀ ਅਤੇ ਪਾਣੀ ਬਿਲ", "Electricity & Water Utilities", 1500000.0, "Utilities", true));
        heads.add(new BudgetHead("SGPC-BUD-05", "ਡਾਕ ਅਤੇ ਕੋਰੀਅਰ ਖਰਚਾ", "Postal & DAK Dispatch Expense", 300000.0, "Administration", false));
        return heads;
    }
}
