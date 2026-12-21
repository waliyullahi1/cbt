export default defineEventHandler((event) => {
  setHeader(event, "content-type", "application/json");
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.virex.cbt",
        sha256_cert_fingerprints: [
          "30:7F:1E:B3:25:6F:8D:FE:D8:E8:B4:AB:24:D0:1F:21:7F:97:32:FD:5E:10:48:77:B4:51:24:8C:C2:23:5E:61",
        ],
      },
    },
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.virex.cbt.debug",
        sha256_cert_fingerprints: [
          "8B:CB:7D:AD:91:50:78:EF:E7:8A:88:3B:CD:44:6D:F6:EE:4B:6C:12:69:36:A5:E4:BF:23:1B:5C:68:38:54:30",
        ],
      },
    },
  ];
});