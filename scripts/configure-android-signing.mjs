import fs from 'node:fs';
import path from 'node:path';

const gradlePath = path.resolve('android/app/build.gradle');
let src = fs.readFileSync(gradlePath, 'utf8');

if (!src.includes('keystore.properties')) {
  const releaseBlock = `
        release {
            def ksPropsFile = rootProject.file("keystore.properties")
            if (ksPropsFile.exists()) {
                def ksProps = new Properties()
                ksPropsFile.withInputStream { ksProps.load(it) }
                storeFile file(ksProps['storeFile'])
                storePassword ksProps['storePassword']
                keyAlias ksProps['keyAlias']
                keyPassword ksProps['keyPassword']
            }
        }`;

  const debugSigningAnchor = "keyPassword 'android'\n        }";
  if (!src.includes(debugSigningAnchor)) {
    throw new Error('Could not locate debug signingConfig block in android/app/build.gradle');
  }
  src = src.replace(debugSigningAnchor, debugSigningAnchor + releaseBlock);

  const releaseSigningAnchor = 'signingConfig signingConfigs.debug\n            def enableShrinkResources';
  if (!src.includes(releaseSigningAnchor)) {
    throw new Error('Could not locate release buildType signingConfig in android/app/build.gradle');
  }
  src = src.replace(
    releaseSigningAnchor,
    'signingConfig rootProject.file("keystore.properties").exists() ? signingConfigs.release : signingConfigs.debug\n            def enableShrinkResources'
  );

  fs.writeFileSync(gradlePath, src);
  console.log('Configured release signing in android/app/build.gradle');
} else {
  console.log('Release signing already configured in android/app/build.gradle');
}
