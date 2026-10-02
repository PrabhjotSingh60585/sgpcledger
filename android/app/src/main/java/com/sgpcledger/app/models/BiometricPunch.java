package com.sgpcledger.app.models;

public class BiometricPunch {
    private String id;
    private String biometricId;
    private String direction;
    private String logDate;
    private String logTime;
    private String deviceNo;
    private String deviceName;
    private String receivedAt;
    private String source;

    public BiometricPunch() {}

    public String getId() { return id; }
    public String getBiometricId() { return biometricId; }
    public String getDirection() { return direction != null ? direction : "In"; }
    public String getLogDate() { return logDate; }
    public String getLogTime() { return logTime; }
    public String getDeviceNo() { return deviceNo; }
    public String getDeviceName() { return deviceName; }
    public String getReceivedAt() { return receivedAt; }
    public String getSource() { return source != null ? source : "LOCAL_JSON"; }
}
