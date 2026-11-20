// SIA 261:2020, annexe C. Coefficients des ouvrages particuliers.
const windReferenceTables = [
 {number:61, title:"Ponts · forces globales", page:102, markup:`
<table>
<tr><th colspan="3" rowspan="2">Section et inclinaison ϑ</th><th colspan="4">h₁/b = 0</th><th colspan="4">h₁/b = 0,15</th></tr><tr><th>c<sub>f1</sub> (l·hₜₒₜ)</th><th>c<sub>f3</sub> (l·b)</th><th>eᵥ/h</th><th>eₕ/b</th><th>c<sub>f1</sub> (l·hₜₒₜ)</th><th>c<sub>f3</sub> (l·b)</th><th>eᵥ/h</th><th>eₕ/b</th></tr><tr>
<td rowspan="3">h : b = 0,110</td>
<td rowspan="3">[e3]
</td>
<td>0°</td><td>1,45</td><td>0,32</td><td>−0,27</td><td>−0,09</td><td>0,92</td><td>0,02</td><td>0,09</td><td>0,00</td>
</tr>
<tr>
<td>−6°</td><td>1,45</td><td>−0,34</td><td>1,41</td><td>−0,26</td><td>0,92</td><td>−0,45</td><td>0,73</td><td>−0,10</td>
</tr>
<tr>
<td>−10°</td><td>1,55</td><td>−0,79</td><td>0,59</td><td>−0,20</td><td>1,12</td><td>−0,54</td><td>0,73</td><td>−0,10</td>
</tr>
<tr>
<td rowspan="3">h : b = 0,282</td>
<td rowspan="3">
[e4]
</td>
<td>0°</td><td>1,65</td><td>−0,41</td><td>1,13</td><td>−0,19</td><td>1,00</td><td>−0,48</td><td>0,95</td><td>−0,18</td>
</tr>
<tr>
<td>−6°</td><td>1,42</td><td>−0,61</td><td>0,92</td><td>−0,22</td><td>1,13</td><td>−0,38</td><td>1,00</td><td>−0,13</td>
</tr>
<tr>
<td>−10°</td><td>1,38</td><td>−0,61</td><td>0,84</td><td>−0,20</td><td>1,24</td><td>−0,30</td><td>1,05</td><td>−0,10</td>
</tr>
<tr>
<td rowspan="3">h : b = 0,510</td>
<td rowspan="3">
[e5]
</td>
<td>0°</td><td>1,72</td><td>−0,87</td><td>0,56</td><td>−0,04</td><td>1,32</td><td>−0,79</td><td>0,57</td><td>0,04</td>
</tr>
<tr>
<td>−6°</td><td>1,73</td><td>−0,78</td><td>0,52</td><td>−0,01</td><td>1,42</td><td>−0,62</td><td>0,55</td><td>−0,02</td>
</tr>
<tr>
<td>−10°</td><td>1,74</td><td>−0,59</td><td>0,47</td><td>0,00</td><td>1,52</td><td>−0,45</td><td>0,55</td><td>−0,01</td>
</tr>
<tr>
<td rowspan="3">h : b = 0,110</td>
<td rowspan="3">
[e6]
</td>
<td>0°</td><td>1,55</td><td>0,14</td><td>−0,48</td><td>−0,09</td><td>1,19</td><td>−0,14</td><td>−0,01</td><td>0,02</td>
</tr>
<tr>
<td>−6°</td><td>1,55</td><td>−0,46</td><td>1,28</td><td>−0,22</td><td>1,12</td><td>−0,44</td><td>0,73</td><td>−0,10</td>
</tr>
<tr>
<td>−10°</td><td>1,55</td><td>−0,84</td><td>0,56</td><td>−0,18</td><td>1,31</td><td>−0,52</td><td>0,73</td><td>−0,10</td>
</tr>
<tr>
<td rowspan="3">h : b = 0,305</td>
<td rowspan="3">
[e7]
</td>
<td>0°</td><td>1,71</td><td>−0,61</td><td>0,93</td><td>−0,19</td><td>1,21</td><td>−0,62</td><td>0,85</td><td>−0,16</td>
</tr>
<tr>
<td>−6°</td><td>1,51</td><td>−0,70</td><td>0,82</td><td>−0,20</td><td>1,28</td><td>−0,42</td><td>0,97</td><td>−0,13</td>
</tr>
<tr>
<td>−10°</td><td>1,54</td><td>−0,67</td><td>0,81</td><td>−0,18</td><td>1,36</td><td>−0,29</td><td>1,05</td><td>−0,09</td>
</tr>
<tr>
<td rowspan="3">h : b = 0,250</td>
<td rowspan="3">
[e8]
</td>
<td>0°</td><td>2,16</td><td>−0,72</td><td>0,87</td><td>−0,19</td><td>1,20</td><td>−0,66</td><td>0,82</td><td>−0,18</td>
</tr>
<tr>
<td>−6°</td><td>1,88</td><td>−0,76</td><td>0,81</td><td>−0,21</td><td>1,28</td><td>−0,53</td><td>0,90</td><td>−0,16</td>
</tr>
<tr>
<td>−10°</td><td>1,72</td><td>−0,70</td><td>0,81</td><td>−0,21</td><td>1,35</td><td>−0,37</td><td>1,04</td><td>−0,14</td>
</tr>
</table>
`},
 {number:62, title:"Ponts en treillis", page:104, markup:`
<table>
<tr><th></th><th>c_f1</th><th>c_f3</th><th>e_v/h</th><th>e_h/b</th></tr>
<tr><th>ϑ</th><th>A</th><th>l·b</th><th></th><th></th></tr>
<tr><td>0°</td><td>1,60</td><td>0,40</td><td>1,93</td><td>0,27</td></tr>
<tr><td>−2°</td><td>1,60</td><td>0,25</td><td>2,67</td><td>0,09</td></tr>
<tr><td>−4°</td><td>1,60</td><td>−0,15</td><td>2,87</td><td>−0,15</td></tr>
<tr><td>−6°</td><td>1,70</td><td>−0,40</td><td>2,60</td><td>−0,25</td></tr>
<tr><td>−10°</td><td>1,93</td><td>−0,70</td><td>2,03</td><td>−0,33</td></tr>
</table>
<table>
<tr><td colspan="2">Avec convoi, la contribution de celui-ci est additionnée</td></tr>
<tr><td></td><td>c_f1 pour le convoi</td></tr>
<tr><td></td><td>A_eff = l_eff · h_eff</td></tr>
<tr><td>Tous les ϑ</td><td>1,3</td></tr>
</table>
`},
 {number:63, title:"Hémisphères", page:104, markup:`
<table>
<tr>
<th rowspan="4">φ</th>
<th colspan="13">Pression</th>
<th colspan="3">Force</th>
</tr>
<tr>
<th colspan="13">c<sub>pe</sub></th>
<th>c<sub>f1</sub></th>
<th>c<sub>f2</sub></th>
<th>c<sub>f3</sub></th>
</tr>
<tr>
<th colspan="13">Angle α</th>
<th colspan="3">Aᵣₑ𝒻</th>
</tr>
<tr>
<th>5°</th><th>15°</th><th>30°</th><th>45°</th><th>60°</th><th>75°</th><th>90°</th><th>105°</th><th>120°</th><th>135°</th><th>150°</th><th>165°</th><th>180°</th>
<th>π·d²/8</th><th>π·d²/8</th><th>π·d²/4</th>
</tr>
<tr>
<td>90°</td>
<td>−0,45</td><td>−0,65</td><td>−0,75</td><td>−0,85</td><td>−0,90</td><td>−0,95</td><td>−1,00</td><td>−0,95</td><td>−0,90</td><td>−0,85</td><td>−0,75</td><td>−0,65</td><td>−0,45</td>
<td>0,21</td><td>0,00</td><td>−0,43</td>
</tr>
<tr>
<td>60°</td>
<td>−0,30</td><td>−0,30</td><td>−0,40</td><td>−0,55</td><td>−0,70</td><td>−0,85</td><td>−1,00</td><td>−0,85</td><td>−0,65</td><td>−0,50</td><td>−0,30</td><td>−0,20</td><td>−0,20</td>
<td>0,21</td><td>0,00</td><td>−0,43</td>
</tr>
<tr>
<td>30°</td>
<td>0,15</td><td>0,15</td><td>0,10</td><td>−0,10</td><td>−0,55</td><td>−0,80</td><td>−1,00</td><td>−0,80</td><td>−0,45</td><td>0,00</td><td>−0,20</td><td>−0,20</td><td>−0,20</td>
<td>0,21</td><td>0,00</td><td>−0,43</td>
</tr>
<tr>
<td>0°</td>
<td>0,60</td><td>0,40</td><td>0,40</td><td>0,10</td><td>−0,40</td><td>−0,75</td><td>−1,00</td><td>−0,75</td><td>−0,20</td><td>−0,20</td><td>−0,20</td><td>−0,20</td><td>−0,20</td>
<td>0,21</td><td>0,00</td><td>−0,43</td>
</tr>
<tr>
<td>−30°</td>
<td>0,15</td><td>0,15</td><td>0,10</td><td>−0,10</td><td>−0,55</td><td>−0,80</td><td>−1,00</td><td>−0,80</td><td>−0,45</td><td>0,00</td><td>−0,20</td><td>−0,20</td><td>−0,20</td>
<td>0,21</td><td>0,00</td><td>−0,43</td>
</tr>
<tr>
<td>−60°</td>
<td>−0,30</td><td>−0,30</td><td>−0,40</td><td>−0,55</td><td>−0,70</td><td>−0,85</td><td>−1,00</td><td>−0,85</td><td>−0,65</td><td>−0,50</td><td>−0,30</td><td>−0,20</td><td>−0,20</td>
<td>0,21</td><td>0,00</td><td>−0,43</td>
</tr>
</table>
`},
 {number:64, title:"Toitures semi-cylindriques", page:105, markup:`
<table>
<tr>
<th rowspan="4"></th>
<th colspan="13">Pression</th>
<th colspan="3">Force</th>
</tr>
<tr>
<th colspan="13">c_pe</th>
<th>c_f1</th><th>c_f2</th><th>c_f3</th>
</tr>
<tr>
<th colspan="13">Angle α (points de mesure)</th>
<th colspan="3">Surface de référ. *</th>
</tr>
<tr>
<th>5°</th><th>15°</th><th>30°</th><th>45°</th><th>60°</th><th>75°</th><th>90°</th><th>105°</th><th>120°</th><th>135°</th><th>150°</th><th>165°</th><th>180°</th>
<th>d·(b+d)/2</th><th>π·d²/8</th><th>d·(b+d)</th>
</tr>
<tr>
<td>ϕ = 0°</td>
<td colspan="13"></td>
<td></td><td></td><td></td>
</tr>
<tr>
<td>mou</td>
<td>0,40</td><td>0,40</td><td>0,30</td><td>−0,30</td><td>−0,70</td><td>−1,10</td><td>−1,20</td><td>−0,75</td><td>−0,30</td><td>−0,30</td><td>−0,30</td><td>−0,30</td><td>−0,30</td>
<td>0,33</td><td>0,00</td><td>−0,56</td>
</tr>
<tr>
<td>rigide</td>
<td>0,45</td><td>0,60</td><td>0,30</td><td>−0,30</td><td>−0,70</td><td>−1,20</td><td>−1,10</td><td>−0,80</td><td>−0,30</td><td>−0,30</td><td>−0,30</td><td>−0,30</td><td>−0,30</td>
<td>0,38</td><td>0,00</td><td>−0,56</td>
</tr>
<tr>
<td></td>
<td colspan="13"></td>
<td>ϕ = 90°</td><td>0,00</td><td>0,21</td><td>−0,50</td>
</tr>
</table>
`},
 {number:65, title:"Cylindres lisses · h/d = 2", page:106, markup:`
<table>
<tr>
<th rowspan="4"></th>
<th colspan="13">Pression</th>
<th colspan="3">Force</th>
</tr>
<tr>
<th colspan="13">c<sub>pe</sub></th>
<th>c<sub>f1</sub></th>
<th>c<sub>f2</sub></th>
<th>c<sub>f3</sub></th>
</tr>
<tr>
<th colspan="13">Angle φ</th>
<th colspan="3">Aᵣₑ𝒻</th>
</tr>
<tr>
<th>5°</th><th>15°</th><th>30°</th><th>45°</th><th>60°</th><th>75°</th><th>90°</th><th>105°</th><th>120°</th><th>135°</th><th>150°</th><th>165°</th><th>180°</th>
<th>h<sub>i</sub> · d</th><th>h · d</th><th>π · d² / 4</th>
</tr>
<tr>
<th>I</th>
<td>0,50</td><td>0,45</td><td>0,30</td><td>−0,25</td><td>−0,60</td><td>−0,70</td><td>−0,75</td><td>−0,75</td><td>−0,50</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td>
<td>0,51</td><td>–</td><td>–</td>
</tr>
<tr>
<th>II</th>
<td>0,65</td><td>0,60</td><td>0,45</td><td>−0,50</td><td>−0,90</td><td>−0,95</td><td>−0,95</td><td>−0,85</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td>
<td>0,49</td><td>–</td><td>–</td>
</tr>
<tr>
<th>III</th>
<td>0,80</td><td>0,75</td><td>0,50</td><td>−0,55</td><td>−1,00</td><td>−1,15</td><td>−1,20</td><td>−1,15</td><td>−0,90</td><td>−0,45</td><td>−0,45</td><td>−0,45</td><td>−0,45</td>
<td>0,65</td><td>–</td><td>–</td>
</tr>
<tr>
<th>IV</th>
<td>0,90</td><td>0,80</td><td>0,50</td><td>−0,25</td><td>−0,75</td><td>−1,25</td><td>−1,40</td><td>−1,25</td><td>−1,00</td><td>−0,60</td><td>−0,60</td><td>−0,60</td><td>−0,60</td>
<td>0,90</td><td>–</td><td>–</td>
</tr>
<tr>
<th>h</th>
<td colspan="13"></td>
<td>1) rapporté à h · d 0,73)</td>
<td>–0,65</td>
<td></td>
</tr>
<tr>
<td></td>
<td colspan="13"><i>ĉ</i><sub>pe</sub> = −2,0</td>
<td colspan="3">c<sub>fr</sub> = 0</td>
</tr>
</table>
`},
 {number:66, title:"Cylindres lisses élancés", page:106, markup:`
<table>
<tr>
<th rowspan="4"></th>
<th colspan="13">Pression</th>
<th colspan="3">Force</th>
</tr>
<tr>
<th colspan="13">c<sub>pe</sub></th>
<th>c<sub>f1</sub></th>
<th>c<sub>f2</sub></th>
<th>c<sub>f3</sub></th>
</tr>
<tr>
<th colspan="13">Angle φ</th>
<th colspan="3">Aᵣₑ𝒻 par mètre de hauteur</th>
</tr>
<tr>
<th>5°</th><th>15°</th><th>30°</th><th>45°</th><th>60°</th><th>75°</th><th>90°</th><th>105°</th><th>120°</th><th>135°</th><th>150°</th><th>165°</th><th>180°</th>
<th>d</th><th>–</th><th>–</th>
</tr>
<tr>
<th>I</th>
<td>0,90</td><td>0,85</td><td>0,65</td><td>0,15</td><td>−0,70</td><td>−1,80</td><td>−1,90</td><td>−1,60</td><td>−1,00</td><td>−0,90</td><td>−0,90</td><td>−0,90</td><td>−0,90</td>
<td>1,25</td><td>–</td><td>–</td>
</tr>
<tr>
<th>II</th>
<td>0,90</td><td>0,70</td><td>0,05</td><td>−0,60</td><td>−1,30</td><td>−2,00</td><td>−2,20</td><td>−1,60</td><td>−0,80</td><td>−0,60</td><td>−0,60</td><td>−0,60</td><td>−0,60</td>
<td>0,58</td><td>–</td><td>–</td>
</tr>
</table>
`},
 {number:67, title:"Cylindres rugueux · h/d = 2", page:107, markup:`
<table>
<tr><th rowspan="4"></th><th colspan="13">Pression</th><th colspan="3">Force</th></tr>
<tr><th colspan="13">c<sub>pe</sub></th><th>c<sub>f1</sub></th><th>c<sub>f2</sub></th><th>c<sub>f3</sub></th></tr>
<tr><th colspan="13">Angle φ</th><th colspan="3">Aᵣₑ𝒻</th></tr>
<tr><th>5°</th><th>15°</th><th>30°</th><th>45°</th><th>60°</th><th>75°</th><th>90°</th><th>105°</th><th>120°</th><th>135°</th><th>150°</th><th>165°</th><th>180°</th><th>h<sub>i</sub> · d</th><th>h · d</th><th>π · d² / 4</th></tr>
<tr><td>I</td><td>0,65</td><td>0,50</td><td>0,20</td><td>−0,15</td><td>−0,60</td><td>−0,90</td><td>−0,70</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>0,49</td><td>–</td><td>–</td></tr>
<tr><td>II</td><td>0,70</td><td>0,60</td><td>0,25</td><td>−0,15</td><td>−0,55</td><td>−0,90</td><td>−0,70</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>0,54</td><td>–</td><td>–</td></tr>
<tr><td>III</td><td>0,75</td><td>0,65</td><td>0,30</td><td>−0,15</td><td>−0,65</td><td>−0,90</td><td>−0,70</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>−0,40</td><td>0,55</td><td>–</td><td>–</td></tr>
<tr><td>IV</td><td>0,85</td><td>0,75</td><td>0,35</td><td>−0,25</td><td>−0,70</td><td>−1,00</td><td>−0,70</td><td>−0,45</td><td>−0,45</td><td>−0,45</td><td>−0,45</td><td>−0,45</td><td>−0,45</td><td>0,62</td><td>–</td><td>–</td></tr>
<tr><td>h</td><td colspan="13"></td><td>1) rapporté à h · d 0,57)</td><td>–</td><td>−0,65</td></tr>
<tr><td colspan="14"></td><td>ĉ<sub>pe</sub> = −2,0</td><td colspan="2">c<sub>fr</sub> = 0</td></tr>
</table>
`},
 {number:68, title:"Cylindres rugueux élancés", page:107, markup:`
<table>
<tr><th rowspan="4">φ</th><th colspan="13">Pression</th><th colspan="3">Force</th></tr>
<tr><th colspan="13">c<sub>pe</sub></th><th>c<sub>f1</sub></th><th>c<sub>f2</sub></th><th>c<sub>f3</sub></th></tr>
<tr><th colspan="13">Angle φ</th><th colspan="3">Aᵣₑ𝒻 par mètre de hauteur</th></tr>
<tr><th>5°</th><th>15°</th><th>30°</th><th>45°</th><th>60°</th><th>75°</th><th>90°</th><th>105°</th><th>120°</th><th>135°</th><th>150°</th><th>165°</th><th>180°</th><th>d</th><th>–</th><th>–</th></tr>
<tr><td>I</td><td>0,95</td><td>0,85</td><td>0,65</td><td>0,15</td><td>−0,70</td><td>−1,60</td><td>−1,60</td><td>−1,25</td><td>−1,05</td><td>−0,95</td><td>−0,95</td><td>−0,95</td><td>−0,95</td><td>1,29</td><td>–</td><td>–</td></tr>
<tr><td>II</td><td>0,95</td><td>0,70</td><td>0,05</td><td>−0,80</td><td>−1,55</td><td>−1,90</td><td>−1,65</td><td>−0,90</td><td>−0,65</td><td>−0,65</td><td>−0,65</td><td>−0,65</td><td>−0,65</td><td>0,50</td><td>–</td><td>–</td></tr>
</table>
`},
 {number:69, title:"Parois et panneaux isolés", page:108, markup:`
<table>
<tr>
<th rowspan="3">φ</th>
<th colspan="9">Force</th>
</tr>
<tr>
<th>c<sub>f1</sub></th><th>e<sub>v</sub></th><th>e<sub>h</sub></th>
<th>c<sub>f1</sub></th><th>e<sub>v</sub></th><th>e<sub>h</sub></th>
<th>c<sub>f1</sub></th><th>e<sub>v</sub></th><th>e<sub>h</sub></th>
</tr>
<tr>
<th colspan="9">Aᵣₑ𝒻 = h · b</th>
</tr>
<tr>
<td>0°</td>
<td>2,00</td><td>0,00</td><td>0,00</td>
<td>1,30</td><td>0,00</td><td>0,00</td>
<td>1,15</td><td>0,00</td><td>0,00</td>
</tr>
<tr>
<td>45°</td>
<td>–</td><td>0,00</td><td>–</td>
<td>1,60</td><td>0,00</td><td>0,2 · b</td>
<td>1,60</td><td>0,00</td><td>0,1 · b</td>
</tr>
<tr>
<td>Cas au sol ci-dessous</td>
<td colspan="3">h₁ = 0</td>
<td colspan="3">h₁ = 0</td>
<td colspan="3">h₁ = 0</td>
</tr>
<tr>
<td>0°</td>
<td>1,20</td><td>0,1 · h</td><td>0,00</td>
<td>1,20</td><td>0,1 · h</td><td>0,00</td>
<td>1,10</td><td>0,1 · h</td><td>0,00</td>
</tr>
<tr>
<td>45°</td>
<td>–</td><td>–</td><td>–</td>
<td>1,50</td><td>0,1 · h</td><td>0,2 · b</td>
<td>1,50</td><td>0,1 · h</td><td>0,1 · b</td>
</tr>
<tr>
<td></td>
<td colspan="3">b : h ≥ 10 : 1</td>
<td colspan="3">b : h ≥ 10 : 1</td>
<td colspan="3">b : h = 1 : 1</td>
</tr>
</table>
`},
 {number:70, title:"Passerelles de liaison fermées", page:108, markup:`
<table>
<tr>
<th rowspan="4">φ</th>
<th colspan="10">Pression</th>
<th colspan="4">Force</th>
</tr>
<tr>
<th colspan="4">c<sub>pe</sub></th>
<th>ĉ<sub>pe</sub></th>
<th colspan="5">c<sub>pi</sub></th>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th><th>c<sub>f3</sub></th><th>c<sub>fr</sub></th>
</tr>
<tr>
<th colspan="4">Zone chargée</th>
<th>–</th>
<th colspan="5">Face avec ouverture dominante</th>
<th colspan="4">Aᵣₑ𝒻</th>
</tr>
<tr><th>A</th><th>B</th><th>C</th><th>D</th>
<th></th>
<th>rép.</th><th>A</th><th>B</th><th>C</th><th>D</th>
<th>b · h</th><th>d · h</th><th>d · b</th><th>d · b</th>
</tr>
<tr>
<td>0°</td>
<td>0,8</td><td>−0,9</td><td>−1,4</td><td>−1,4</td>
<td>−2,0</td>
<td>−0,7</td><td>0,8</td><td>−0,9</td><td>−1,4</td><td>−1,4</td>
<td>1,7</td><td>–</td><td>0</td><td>0</td>
</tr>
</table>
`},
 {number:71, title:"Profilés", page:109, markup:`
<table>
<tr>
<th rowspan="3">φ</th>
<th colspan="12">Force</th>
</tr>
<tr>
<th colspan="12">Aᵣₑ𝒻 = h · l &nbsp;&nbsp; (l = longueur du profilé)</th>
</tr>
<tr>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th>
<th>c<sub>f1</sub></th><th>c<sub>f2</sub></th>
</tr>
<tr>
<td>0°</td>
<td>1,9</td><td>0,95</td>
<td>1,8</td><td>1,8</td>
<td>1,75</td><td>0,1</td>
<td>1,6</td><td>0</td>
<td>2,0</td><td>0</td>
<td>2,05</td><td>0</td>
</tr>
<tr>
<td>45°</td>
<td>1,8</td><td>0,8</td>
<td>2,1</td><td>1,8</td>
<td>0,85</td><td>0,85</td>
<td>1,5</td><td>−0,1</td>
<td>1,2</td><td>0,9</td>
<td>1,85</td><td>0,6</td>
</tr>
<tr>
<td>90°</td>
<td>2,0</td><td>1,7</td>
<td>−1,9</td><td>−1,0</td>
<td>0,1</td><td>1,75</td>
<td>−0,95</td><td>0,7</td>
<td>−1,6</td><td>2,15</td>
<td>0</td><td>0,6</td>
</tr>
<tr>
<td>135°</td>
<td>−1,8</td><td>−0,1</td>
<td>−2,0</td><td>0,3</td>
<td>−0,75</td><td>0,75</td>
<td>−0,5</td><td>1,05</td>
<td>−1,1</td><td>2,4</td>
<td>−1,6</td><td>0,4</td>
</tr>
<tr>
<td>180°</td>
<td>−2,0</td><td>0,1</td>
<td>−1,4</td><td>−1,4</td>
<td>−1,75</td><td>−0,1</td>
<td>−1,5</td><td>0</td>
<td>−1,7</td><td>±2,1</td>
<td>−1,8</td><td>0</td>
</tr>
<tr>
<td colspan="2"></td>
<td colspan="2"></td>
<td colspan="2"></td>
<td colspan="2"></td>
<td colspan="2"></td>
<td colspan="2"></td>
</tr>
<tr>
<td colspan="2">
[e2]
</td>
<td colspan="2">
[e3]
</td>
<td colspan="2">
[e4]
</td>
<td colspan="2">
[e5]
</td>
<td colspan="2">
[e6]
</td>
<td colspan="2">
[e7]
</td>
</tr>
<tr>
<td colspan="2">0°</td>
<td>1,4</td><td>0</td>
<td>2,05</td><td>0</td>
<td>1,6</td><td>0</td>
<td>2,0</td><td>0</td>
<td>2,1</td><td>0</td>
<td>2,0</td><td>0</td>
</tr>
<tr>
<td colspan="2">45°</td>
<td>1,2</td><td>1,6</td>
<td>1,95</td><td>0,6</td>
<td>1,5</td><td>1,5</td>
<td>1,8</td><td>0,1</td>
<td>1,4</td><td>0,7</td>
<td>1,55</td><td>1,55</td>
</tr>
<tr>
<td colspan="2">90°</td>
<td>0</td><td>2,2</td>
<td>±0,5</td><td>0,9</td>
<td>0</td><td>1,9</td>
<td>0</td><td>0,1</td>
<td>0</td><td>0,75</td>
<td>0</td><td>2,0</td>
</tr>
<tr>
<td colspan="2">
[e8]
</td>
<td colspan="2">
[e9]
</td>
<td colspan="2">
[e10]
</td>
<td colspan="2">
[e11]
</td>
<td colspan="2">
[e12]
</td>
<td colspan="2">
[e13]
</td>
</tr>
<tr>
<td colspan="2"></td>
<td colspan="12">Réduction pour élancement</td>
</tr>
<tr>
<td colspan="2"></td>
<td colspan="2">l : h<sub>φ</sub> resp. l : h</td>
<td>5</td><td>10</td><td>20</td><td>35</td><td>50</td><td>100</td><td>∞</td>
</tr>
<tr>
<td colspan="2"></td>
<td colspan="2">c<sub>red</sub></td>
<td>0,6</td><td>0,65</td><td>0,75</td><td>0,85</td><td>0,9</td><td>0,95</td><td>1,0</td>
</tr>
</table>
`},
 {number:72, title:"Fils, barres, tubes et câbles", page:110, markup:`
<table>
<tr>
<th rowspan="2">d·√qₚ₀ · (z/10)<sup>αᵣ</sup></th>
<th colspan="5">Force c<sub>f</sub></th>
</tr>
<tr>
<th colspan="5">Aᵣₑ𝒻 = d · l &nbsp;&nbsp; (d = diamètre, l = longueur, les deux en m)</th>
</tr>
<tr>
<td>≤ 0,07</td>
<td>1,2</td>
<td>1,2</td>
<td>1,2</td>
<td>1,2</td>
<td>1,3</td>
</tr>
<tr>
<td>&gt; 0,07</td>
<td>0,5</td>
<td>0,7</td>
<td>0,6</td>
<td>0,9</td>
<td>1,1</td>
</tr>
<tr>
<td>
d
</td>
<td>fils et barres lisses, tubes</td>
<td>fils et barres peu rugueux</td>
<td>câbles conducteurs ou porteurs lisses</td>
<td>câbles conducteurs ou porteurs à torons fins</td>
<td>câbles conducteurs ou porteurs à gros torons</td>
</tr>
</table>
`},
 {number:73, title:"Treillis plans", page:111, markup:`
<table>
<tr><th colspan="8">Force</th></tr>
<tr><th colspan="8">Aᵣₑ𝒻 = A<sub>p</sub></th></tr>
<tr>
<th>A<sub>p</sub> : A</th>
<th>0,01</th><th>0,1</th><th>0,15</th><th>0,2</th><th>0,3 à 0,8</th><th>0,95</th><th>1,0</th>
</tr>
<tr>
<th>c<sub>f1</sub></th>
<td>2,0</td><td>1,9</td><td>1,8</td><td>1,7</td><td>1,6</td><td>1,8</td><td>2,0</td>
</tr>
<tr><th colspan="8">Facteur de réduction c<sub>red</sub> tenant compte de l’élancement</th></tr>
<tr>
<th>A<sub>p</sub> : A</th>
<th></th><th></th><th>0,25</th><th>0,5</th><th>0,9</th><th>0,95</th><th>1,0</th>
</tr>
<tr>
<th>l : h = 5</th>
<td></td><td></td><td>0,96</td><td>0,91</td><td>0,87</td><td>0,77</td><td>0,6</td>
</tr>
<tr>
<th>l : h = 20</th>
<td></td><td></td><td>0,98</td><td>0,97</td><td>0,94</td><td>0,89</td><td>0,75</td>
</tr>
<tr>
<th>l : h = 50</th>
<td></td><td></td><td>0,99</td><td>0,98</td><td>0,97</td><td>0,95</td><td>0,9</td>
</tr>
<tr>
<th>l : h = ∞</th>
<td></td><td></td><td>1,0</td><td>1,0</td><td>1,0</td><td>1,0</td><td>1,0</td>
</tr>
<tr><th colspan="8">Coefficient α pour effet d’écran</th></tr>
<tr>
<th>A<sub>p</sub> : A</th>
<th>0,1</th><th>0,2</th><th>0,3</th><th>0,4</th><th>0,5</th><th>0,6 à 1,0</th>
</tr>
<tr>
<th>s : h = 0,5</th>
<td>0,93</td><td>0,75</td><td>0,56</td><td>0,38</td><td>0,19</td><td>0</td>
</tr>
<tr>
<th>s : h = 1</th>
<td>0,99</td><td>0,81</td><td>0,65</td><td>0,48</td><td>0,32</td><td>0,15</td>
</tr>
<tr>
<th>s : h = 2</th>
<td>1,0</td><td>0,87</td><td>0,73</td><td>0,59</td><td>0,44</td><td>0,3</td>
</tr>
<tr>
<th>s : h = 4</th>
<td>1,0</td><td>0,9</td><td>0,78</td><td>0,65</td><td>0,52</td><td>0,4</td>
</tr>
<tr>
<th>s : h = 6</th>
<td>1,0</td><td>0,93</td><td>0,83</td><td>0,72</td><td>0,61</td><td>0,5</td>
</tr>
</table>
`},
 {number:74, title:"Treillis spatiaux", page:112, markup:`
<table>
<tr><td colspan="6">Force pour treillis avec profils à arêtes vives</td></tr>
<tr><td colspan="6">Aᵣₑ𝒻 = h · l</td></tr>
<tr><td colspan="6">cβ = c<sub>red</sub> · c<sub>f1</sub> &nbsp; ou &nbsp; c<sub>red</sub> · c<sub>f2</sub>; c<sub>f1</sub> et c<sub>f2</sub> selon le tableau 71</td></tr>
<tr><td colspan="6">Facteur de réduction tenant compte de l’inclinaison β</td></tr>
<tr>
<td>β</td>
<td>0°</td>
<td>15°</td>
<td>30°</td>
<td>45°</td>
<td>60°</td>
</tr>
<tr>
<td>c<sub>red</sub></td>
<td>1,0</td>
<td>0,98</td>
<td>0,93</td>
<td>0,88</td>
<td>0,8</td>
</tr>
</table>
<table>
<tr><td colspan="7">Force pour treillis avec barres rondes, d et z en m, q<sub>p0</sub> en kN/m²</td></tr>
<tr><td colspan="7">Aᵣₑ𝒻 = d · l</td></tr>
<tr>
<td rowspan="2">d · √q<sub>p0</sub> · (z/10)<sup>α<sub>r</sub></sup> ≤ 0,07</td>
<td>β</td>
<td>0°</td>
<td>15°</td>
<td>30°</td>
<td>45°</td>
<td>60°</td>
</tr>
<tr>
<td>c<sub>β</sub></td>
<td>1,2</td>
<td>1,16</td>
<td>1,04</td>
<td>0,85</td>
<td>0,6</td>
</tr>
<tr>
<td rowspan="2">d · √q<sub>p0</sub> · (z/10)<sup>α<sub>r</sub></sup> &gt; 0,07</td>
<td>β</td>
<td>0°</td>
<td>15°</td>
<td>30°</td>
<td>45°</td>
<td>60°</td>
</tr>
<tr>
<td>c<sub>β</sub></td>
<td>0,6</td>
<td>0,58</td>
<td>0,53</td>
<td>0,42</td>
<td>0,28</td>
</tr>
</table>
`},
 {number:75, title:"Parois bombées", page:113, markup:`
<table>
<tr><th colspan="10">Aᵣₑ𝒻 = b · h</th></tr>
<tr>
<th></th>
<th colspan="7">c<sub>f1</sub></th>
<th>c<sub>f2</sub></th>
</tr>
<tr>
<th></th>
<th colspan="7">quatre côtés libres</th>
<th>entre deux planchers</th>
<th></th>
</tr>
<tr>
<th>φ</th>
<th>h : b<br>0,05</th>
<th>0,1</th>
<th>0,33</th>
<th>1</th>
<th>3</th>
<th>10</th>
<th>20</th>
<th>0,33</th>
<th>–</th>
</tr>
<tr>
<td>0° à 10°</td>
<td>1,61</td><td>1,5</td><td>1,32</td><td>1,35</td><td>1,3</td><td>1,37</td><td>1,54</td><td>1,92</td><td>±0,1</td>
</tr>
<tr>
<td>10° à 20°</td>
<td>1,58</td><td>1,62</td><td>1,36</td><td>1,38</td><td>1,33</td><td>1,34</td><td>1,52</td><td>1,9</td><td>±0,1</td>
</tr>
<tr>
<td>36° à 39°</td>
<td>1,2</td><td>1,3</td><td>1,98</td><td>1,42</td><td>1,13</td><td>1,3</td><td>1,46</td><td>1,75</td><td>±0,1</td>
</tr>
<tr>
<td>48° à 50°</td>
<td>0,95</td><td>1,03</td><td>1,68</td><td>1,8</td><td>1,09</td><td>1,25</td><td>1,68</td><td>2,05</td><td>±0,25</td>
</tr>
<tr>
<td>52° à 54°</td>
<td>0,88</td><td>0,91</td><td>1,60</td><td>1,72</td><td>1,1</td><td>1,21</td><td>2,08</td><td>2,43</td><td>±0,25</td>
</tr>
<tr>
<td>68° à 70°</td>
<td>0,59</td><td>0,46</td><td>1,05</td><td>1,2</td><td>1,34</td><td>1,38</td><td>1,6</td><td>1,72</td><td>±0,25</td>
</tr>
<tr>
<td colspan="10">Variation de c<sub>f1</sub> autour de la valeur moyenne : ±20%</td>
</tr>
</table>
`},
 {number:76, title:"Drapeaux et fanions", page:113, markup:`
<table>
<tr><th colspan="10">Aᵣₑ𝒻 A = h · d &nbsp;&nbsp; resp. &nbsp; 1/2 h · d</th></tr>
<tr>
<td colspan="10">
c<sub>fr</sub> = 0,0244 + c<sub>f</sub> · G / (h · ρ · g)<br>
Où: G : charge de surface de l’étoffe mouillée en N/m²<br>
g : accélération de la pesanteur<br>
ρ : masse volumique de l’air = 1,2 kg/m³
</td>
</tr>
<tr>
<th>A : h²</th>
<th>0,1</th><th>0,2</th><th>0,4</th><th>0,6</th><th>1</th><th>2</th><th>4</th><th>6</th><th>10</th>
</tr>
<tr>
<th>c<sub>f</sub></th>
<td>10</td><td>4,6</td><td>2,2</td><td>1,4</td><td>0,8</td><td>0,36</td><td>0,17</td><td>0,11</td><td>0,06</td>
</tr>
<tr>
<td colspan="10">Variation de c<sub>f</sub> autour de la valeur moyenne : ± 30% pour la forme rectangulaire,<br>± 10 % pour la forme triangulaire</td>
</tr>
</table>
`}
];
const windBridgeContinuation = [["0,91","−0,01","−0,50","0,00","0,77","0,49","−0,64","−0,20","1,10","1,06","−0,59","−0,16"],["1,07","−0,27","0,41","−0,01","0,85","−0,10","1,41","−0,06","1,11","0,63","−0,59","−0,09"],["1,23","−0,37","0,86","−0,05","0,54","−0,63","0,59","−0,20","1,04","0,28","0,00","−0,01"],["1,14","−0,38","0,94","−0,08","1,16","0,00","1,19","0,00","1,12","0,39","0,50","0,02"],["1,27","−0,26","0,97","−0,06","0,87","−0,23","1,40","−0,17","0,98","0,29","0,68","0,04"],["1,36","−0,19","1,02","−0,04","0,72","−0,52","0,89","−0,24","0,87","0,14","0,86","0,04"],["1,67","−0,79","0,57","−0,03","0,92","−0,44","0,55","−0,02","1,33","−0,11","0,39","0,00"],["1,81","−0,61","0,57","−0,02","0,85","−0,53","0,56","−0,04","1,14","−0,28","0,42","0,01"],["1,81","−0,45","0,56","−0,01","0,86","−0,58","0,54","−0,03","1,01","−0,35","0,44","0,01"],["1,07","−0,20","−0,57","0,00","0,81","0,36","−0,72","−0,25","1,48","1,06","−0,54","−0,16"],["1,26","−0,41","0,39","−0,15","1,00","−0,26","1,11","−0,07","1,43","0,56","−0,53","−0,10"],["1,37","−0,50","0,83","−0,04","0,73","−0,68","0,59","−0,21","1,30","0,14","0,05","−0,05"],["1,26","−0,57","0,87","−0,10","1,14","−0,14","1,10","−0,06","1,47","0,37","0,55","0,02"],["1,42","−0,40","0,94","−0,07","0,97","−0,38","1,10","−0,19","1,28","0,20","0,75","0,02"],["1,44","−0,31","0,99","−0,06","0,86","−0,56","0,88","−0,21","1,12","0,04","0,90","0,01"],["1,28","−0,58","0,87","−0,10","1,30","−0,21","1,09","−0,09","1,57","0,40","0,57","0,02"],["1,41","−0,47","0,96","−0,10","1,05","−0,38","1,13","−0,20","1,43","0,18","0,81","0,03"],["1,57","−0,34","1,03","−0,07","0,88","−0,52","0,96","−0,26","1,22","0,13","0,97","0,02"]];

// Shared section outlines, centred on (20,20); h = 20 drawing units.
const windProfileShapes={
 2:'M15 10H25V30H22V13H15Z',
 3:'M10 10H30V30H27V13H10Z',
 4:'M19 10H21V19H30V21H21V30H19V21H10V19H19Z',
 5:'M15.5 10H17.5V19H24.5V21H17.5V30H15.5Z',
 6:'M9 10H12V15H17V19H31V21H17V25H12V30H9Z',
 7:'M15.7 10H24.3V30H15.7V28H22.3V12H15.7Z',
 8:'M4 10H36V12H27V28H36V30H4V28H13V12H4ZM15 12V28H25V12Z',
 9:'M15.2 10H24.8V12H21V28H24.8V30H15.2V28H19V12H15.2Z',
 10:'M10 10H30V12H21V28H30V30H10V28H19V12H10Z',
 11:'M19 10H21V30H19Z',
 12:'M15 10H25V30H15Z',
 13:'M10 10H30V30H10Z'
};
function windBridgeContinuationTable(){
 const coeffs=['c<sub>f1</sub>','c<sub>f3</sub>','eᵥ/h','eₕ/b'];
 return referenceTable('Tableau 61 · suite, p. 103',['Ligne dans l’ordre de la planche',...['0,35 · cas 1','0,15 · cas 2','0,35 · cas 3'].flatMap(group=>coeffs.map(c=>group+' · '+c))],windBridgeContinuation.map((r,i)=>[i+1,...r]),'Identifier la section et le cas de trafic sur la planche de la norme avant d’utiliser les coefficients.');
}

function windSpecialHighlights(number,markup){
 if(String(state.table)!==String(number)||![69,70,71].includes(number)||!specialWindResult(number))return markup;
 const input=specialWindInput(number);
 let angleRow=0;
 const mark=(cell)=>cell.replace(/^(<td[^>]*>)([\s\S]*?)(<\/td>)$/, '$1<span class="selected-cpe" title="Utilisé dans le calcul">$2</span>$3');
 return markup.replace(/<tr>\s*<td>(0|45|90|135|180)°<\/td>[\s\S]*?<\/tr>/g,(row,angle)=>{
  let columns=[];
  if(number===69){
   const group=['between','free','square'].indexOf(input.configuration??'between');
   const h=input.height,clearance=input.clearance;
   const raised=angleRow++<2;
   if(group>=0&&input.b>0&&h>0&&Number.isFinite(clearance)&&clearance>=0&&
      (raised?clearance>0:clearance<h/4)&&windPanelAngles(input).includes(Number(angle)))columns=[1+group*3,2+group*3,3+group*3];
  }
  if(number===70&&input.b>0&&input.height>0&&input.d>0){
   columns=[1,2,3,4,5,11,13,14];
   const opening=['distributed','A','B','C','D'].indexOf(input.configuration??'distributed');
   if(opening>=0)columns.push(6+opening);
  }
  if(number===71){
   const selected=windProfile71Input();
   const profile=selected[1]-2;
   const rowIndex=angleRow++;
   const angleValue=Number(input.profileAngle);
   const selectedAngle=selected[2][angleValue/45]?angleValue:0;
   if((rowIndex<5)===(profile<6)&&Number(angle)===selectedAngle)columns=[1+(profile%6)*2,2+(profile%6)*2];
  }
  let column=0;
  return row.replace(/<td(?:\s[^>]*)?>[\s\S]*?<\/td>/g,cell=>columns.includes(column++)?mark(cell):cell);
 });
}


function windManualSourceCells(number,markup,section,interactive){
 const input=specialWindInput(number);
 let index=0;
 return markup.replace(/(<td(?:\s[^>]*)?>)\s*([−-]?\d+(?:[,.]\d+)?)\s*(<\/td>)/g,(cell,open,label,close)=>{
  const key=section+'-'+index++;
  const value=Number(label.replace('−','-').replace(',','.'));
  const used=input.sourceCell===key&&input.coefficient===value&&specialWindResult(number);
  const content=interactive?`<button type="button" class="wind-source-cell ${used?'selected-cpe':''}" aria-pressed="${Boolean(used)}" data-wind-source-cell="${key}" data-wind-source-value="${value}" title="Reporter cette valeur comme coefficient">${label}</button>`:used?`<span class="selected-cpe">${label}</span>`:label;
  return open+content+close;
 });
}

function windSelectedReference(id,includeDiagram=false){
 const {number,title,page,markup}=specialWindTable(id);
  const rendered=markup.replace(/\[e(\d+)\]/g,(_,id)=>{
   if(number===71){
    return `<svg viewBox="0 0 40 40" width="40" height="40" role="img" aria-label="Section ${id-1}"><path fill="currentColor" fill-rule="evenodd" d="${windProfileShapes[id]}"/></svg><br>Section ${id-1}`;
   }
   return 'Section '+(Number(id)-2);
  });
  const note={
   61:'Identifier la section et le trafic sur les coupes de référence. La suite du tableau figure à la page 103.',
   69:'Le cas du panneau isolé peut servir pour un garde-corps plein si la géométrie correspond. Pour 0 < h₁ < h/4, retenir le cas défavorable. La poussée des personnes est traitée dans l’onglet Garde-corps.',
   70:'Proportions h:b:d = 1:10:1. Les coefficients s’appliquent à la passerelle fermée.',
   71:'Vérifier les dimensions des sections et les axes sur la planche.',
   72:'Pour les barres et tubes, vérifier l’élancement et les effets de bord. Pour les câbles tendus, consulter le diagramme associé.'
  }[number];
  return `<details class="advanced" open><summary>Tableau ${number} · ${title}</summary>${includeDiagram?windSpecialSheet(number):''}<div class="tablewrap">${[69,70,71].includes(number)?windSpecialHighlights(number,rendered):windManualSourceCells(number,rendered,"main",!includeDiagram)}</div>${note?'<p class="help">'+note+'</p>':''}${number===61?windManualSourceCells(61,windBridgeContinuationTable().replace("<details ","<details open "),"suite",!includeDiagram):''}<p class="help">SIA 261:2020 · p. ${page}</p></details>`;
}
