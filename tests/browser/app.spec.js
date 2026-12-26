import {test,expect} from '@playwright/test';
test('import, detect, themes and configuration',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Traduisez vos sous-titres.'})).toBeVisible();
 await page.getByText('Essayer avec un fichier exemple').click();
 await expect(page.locator('#source')).toHaveValue('fr');
 await expect(page.locator('tbody tr')).toHaveCount(3);
 await expect(page.getByRole('button',{name:'Traduire',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Changer le thème'}).click();
 const theme=await page.locator('html').getAttribute('data-theme');
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
 await page.locator('input[type=file]').setInputFiles({name:'invalid.srt',mimeType:'text/plain',buffer:Buffer.from('bad file')});
 await expect(page.getByRole('alert')).toContainText('Sous-titre invalide');
});
test('real WASM translation and SRT/ZIP exports',async({page})=>{
 test.skip(!process.env.REAL_MODEL,'Set REAL_MODEL=1 to download the actual ONNX model and test inference.');
 test.setTimeout(300000);
 await page.goto('/');
 await page.getByText('Essayer avec un fichier exemple').click();
 await page.getByLabel('Moteur local').selectOption('wasm');
 await page.getByRole('button',{name:'Traduire',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Traduction terminée',{timeout:270000});
 await expect(page.getByLabel('Traduction 1')).not.toHaveValue('Bonjour et bienvenue dans cette vidéo !');
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Exporter EN .srt'}).click();expect((await dl).suggestedFilename()).toBe('exemple.en.srt');
 const zip=page.waitForEvent('download');await page.getByRole('button',{name:'ZIP',exact:true}).click();expect((await zip).suggestedFilename()).toBe('exemple-translations.zip');
});
